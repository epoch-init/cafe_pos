from rest_framework import views, viewsets, status
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from api.models import Sale, SaleItem, Product, ProductVariant, Table, TableOrder, AccountingDay, Kitchen
from api.serializers.sales import SaleSerializer, CheckoutInputSerializer, BilliardsCheckoutSerializer
from api.permissions import IsCashierOrAdmin, IsSuperAdminUser
from api.services.shift_service import get_current_active_shift

class SaleViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Sale.objects.all().order_by('-created_at')
    serializer_class = SaleSerializer
    permission_classes = [IsCashierOrAdmin]

class CheckoutAPIView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    @transaction.atomic
    def post(self, request):
        serializer = CheckoutInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        active_day = get_current_active_shift(auto_rotate=True)
        if not active_day:
            return Response({"error": "No active accounting day. Admin must open a shift or enable automatic shifts."}, status=status.HTTP_400_BAD_REQUEST)

        table_id = data.get('table_id') or 0
        is_table_order = table_id > 0
        table = None

        if is_table_order:
            table = Table.objects.select_for_update().get(id=table_id)
            if table.status == 'occupied':
                is_authorized = (
                    table.opener_user == request.user or
                    request.user.role in ['superadmin', 'admin', 'manager'] or
                    request.user.is_superuser
                )
                if not is_authorized:
                    opener_name = table.opener_user.username if table.opener_user else "another server"
                    return Response(
                        {"error": f"Permission Denied: Table {table.name} is currently assigned to @{opener_name}."},
                        status=status.HTTP_403_FORBIDDEN
                    )

        total = 0
        total_cost = 0
        sale_items_to_create = []

        sale = Sale.objects.create(
            user=request.user,
            accounting_day=active_day,
            table=table,
            total=0, total_cost=0, paid_amount=0,
            payment_method=data.get('payment_method', 'cash'),
            is_paid=not is_table_order
        )

        for item in data['items']:
            product = Product.objects.select_for_update().get(id=item['product_id'])
            qty = item['qty']
            price = item['price']
            subtotal = qty * price
            
            total += subtotal
            total_cost += (qty * product.cost_price)

            variant = None
            variant_shots = 0
            if item.get('variant_id'):
                try:
                    variant = ProductVariant.objects.get(id=item['variant_id'])
                    variant_shots = variant.shots_per_variant
                except ProductVariant.DoesNotExist:
                    pass
            
            shots_used = qty * variant_shots if variant_shots > 0 else qty * product.shots_per_unit
            deduct_qty = shots_used / product.shots_per_unit if product.shots_per_unit > 0 else shots_used
            
            product.stock_quantity -= deduct_qty
            product.save()

            sale_items_to_create.append(SaleItem(
                sale=sale,
                product=product,
                variant=variant,
                kitchen=product.kitchen,
                product_name=item['receipt_name'],
                unit_price=price,
                qty=qty,
                subtotal=subtotal,
                stock_deducted=deduct_qty
            ))

        SaleItem.objects.bulk_create(sale_items_to_create)
        
        sale.total = total
        sale.paid_amount = total if not is_table_order else 0
        sale.total_cost = total_cost
        sale.save()

        if is_table_order:
            table_order = TableOrder.objects.create(
                table=table,
                user=request.user,
                sale=sale,
                is_open=True,
                total=total
            )
            table.status = 'occupied'
            table.running_total += total
            table.opener_user = table.opener_user or request.user
            table.active_order_id = table_order.id
            table.save()

        server_ticket = {
            "order_id": sale.id,
            "server": request.user.username,
            "destination": f"Table {table.name}" if is_table_order else "Walk-in",
            "created_at": sale.created_at.strftime('%Y-%m-%d %H:%M'),
            "items": [{"name": i.product_name, "qty": float(i.qty), "price": float(i.unit_price), "subtotal": float(i.subtotal)} for i in sale_items_to_create],
            "total": float(total),
            "is_paid": sale.is_paid
        }

        kitchen_groups = {}
        for item in sale_items_to_create:
            k_id = item.kitchen.id if item.kitchen else 0
            k_name = item.kitchen.name if item.kitchen else "General Prep"
            k_printer = item.kitchen.printer_target if item.kitchen else ""

            if k_id not in kitchen_groups:
                kitchen_groups[k_id] = {
                    "kitchen_id": k_id,
                    "kitchen_name": k_name,
                    "printer_target": k_printer,
                    "destination": f"Table {table.name}" if is_table_order else "Walk-in",
                    "server": request.user.username,
                    "created_at": sale.created_at.strftime('%Y-%m-%d %H:%M'),
                    "items": []
                }
            kitchen_groups[k_id]["items"].append({
                "name": item.product_name,
                "qty": float(item.qty)
            })

        return Response({
            "status": "success",
            "sale_id": sale.id,
            "is_paid": sale.is_paid,
            "server_ticket": server_ticket,
            "kitchen_tickets": list(kitchen_groups.values())
        })

class BilliardsCheckoutAPIView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    @transaction.atomic
    def post(self, request):
        serializer = BilliardsCheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        active_day = get_current_active_shift(auto_rotate=True)
        if not active_day:
            return Response({"error": "No active accounting day."}, status=status.HTTP_400_BAD_REQUEST)

        amount = data['amount']
        
        sale = Sale.objects.create(
            user=request.user,
            accounting_day=active_day,
            total=amount, paid_amount=amount, total_cost=0,
            is_paid=True
        )

        SaleItem.objects.create(
            sale=sale,
            product=None, 
            product_name=f"Billiards - {data['mode'].capitalize()} ({data['minutes']} min)",
            unit_price=amount,
            qty=1,
            subtotal=amount
        )

        return Response({"status": "success", "sale_id": sale.id})

class VoidSaleAPIView(views.APIView):
    permission_classes = [IsSuperAdminUser]

    @transaction.atomic
    def post(self, request):
        sale_id = request.data.get('sale_id')
        sale = get_object_or_404(Sale, id=sale_id, is_void=False)
        
        for item in sale.items.all():
            if item.product:
                product = Product.objects.select_for_update().get(id=item.product.id)
                product.stock_quantity += item.stock_deducted
                product.save()

        sale.is_void = True
        sale.save()

        return Response({"status": "success", "message": f"Sale #{sale.id} successfully voided and stock restored."})

class MyShiftSalesView(views.APIView):
    """
    Dedicated personal shift sales summary for waitstaff and cashiers.
    Isolates records to strictly the logged-in user for any chosen shift.
    """
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        user = request.user
        shift_id = request.query_params.get('shift_id')

        all_shifts = AccountingDay.objects.all().order_by('-datetime_opened')
        shifts_data = [
            {
                "id": s.id,
                "name": s.name,
                "shift_type": s.shift_type,
                "datetime_opened": s.datetime_opened,
                "datetime_closed": s.datetime_closed,
                "active_status": s.active_status,
            }
            for s in all_shifts
        ]

        if shift_id:
            try:
                shift = AccountingDay.objects.get(id=shift_id)
            except (AccountingDay.DoesNotExist, ValueError):
                return Response({"error": "Shift not found."}, status=status.HTTP_404_NOT_FOUND)
        else:
            shift = get_current_active_shift(auto_rotate=True)
            if not shift:
                shift = all_shifts.filter(active_status=True).first() or all_shifts.first()

        if not shift:
            return Response({
                "shift": None,
                "shifts": shifts_data,
                "summary": {"total_sales": 0.0, "order_count": 0, "avg_ticket": 0.0, "void_count": 0, "void_amount": 0.0},
                "items_sold": [],
                "orders": []
            })

        user_sales = Sale.objects.filter(accounting_day=shift, user=user)
        completed_sales = user_sales.filter(is_void=False)
        voided_sales = user_sales.filter(is_void=True)

        total_sales = float(completed_sales.aggregate(val=Sum('total'))['val'] or 0)
        order_count = completed_sales.count()
        avg_ticket = round(total_sales / order_count, 2) if order_count > 0 else 0.0
        void_count = voided_sales.count()
        void_amount = float(voided_sales.aggregate(val=Sum('total'))['val'] or 0)

        items_sold_qs = (
            SaleItem.objects.filter(sale__in=completed_sales)
            .values('product_name', 'unit_price')
            .annotate(
                quantity=Sum('qty'),
                total_price=Sum('subtotal')
            )
            .order_by('-total_price')
        )
        items_sold = [
            {
                "name": item['product_name'],
                "unit_price": float(item['unit_price']),
                "quantity": float(item['quantity']),
                "total_price": float(item['total_price']),
            }
            for item in items_sold_qs
        ]

        orders_qs = completed_sales.select_related('table').prefetch_related('items').order_by('-created_at')
        orders_data = [
            {
                "id": sale.id,
                "created_at": sale.created_at,
                "destination": f"Table {sale.table.name}" if sale.table else "Walk-in",
                "payment_method": sale.payment_method,
                "total": float(sale.total),
                "is_paid": sale.is_paid,
                "items": [
                    {
                        "name": item.product_name,
                        "qty": float(item.qty),
                        "unit_price": float(item.unit_price),
                        "subtotal": float(item.subtotal),
                    }
                    for item in sale.items.all()
                ]
            }
            for sale in orders_qs
        ]

        return Response({
            "shift": {
                "id": shift.id,
                "name": shift.name,
                "shift_type": shift.shift_type,
                "datetime_opened": shift.datetime_opened,
                "datetime_closed": shift.datetime_closed,
                "active_status": shift.active_status,
            },
            "shifts": shifts_data,
            "summary": {
                "total_sales": total_sales,
                "order_count": order_count,
                "avg_ticket": avg_ticket,
                "void_count": void_count,
                "void_amount": void_amount,
            },
            "items_sold": items_sold,
            "orders": orders_data,
        })
