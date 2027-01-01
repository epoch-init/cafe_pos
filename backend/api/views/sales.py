from rest_framework import views, viewsets, status
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Sum, F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from decimal import Decimal
from api.models import Sale, SaleItem, Product, ProductVariant, Table, TableOrder, AccountingDay, Kitchen, Log, User, Setting
from api.serializers.sales import SaleSerializer, CheckoutInputSerializer, BilliardsCheckoutSerializer
from api.permissions import IsCashierOrAdmin, IsAdminUserRole
from api.services.shift_service import get_current_active_shift
from api.services.drm_service import is_system_activated, get_allowed_trial_product_ids, TRIAL_MAX_PRODUCTS
from api.services.inventory_service import deduct_inventory_for_sale_item, restore_inventory_for_sale_item
from api.services.printer_service import (
    build_kitchen_ticket_bytes,
    build_customer_receipt_bytes,
    dispatch_print_in_background
)
from api.utils import get_canonical_english_name

class SaleViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Sale.objects.all().order_by('-created_at')
    serializer_class = SaleSerializer
    permission_classes = [IsCashierOrAdmin]

class NextOrderIdView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        table_id = request.query_params.get('table_id')
        if table_id:
            try:
                table = Table.objects.get(id=table_id)
                if table.status == 'occupied' and table.active_order_id:
                    existing_rounds = TableOrder.objects.filter(table=table, is_open=True).count()
                    return Response({
                        "next_order_id": table.active_order_id,
                        "round_number": max(1, existing_rounds + 1),
                        "is_existing_order": True
                    })
            except (Table.DoesNotExist, ValueError):
                pass

        latest = Sale.objects.order_by('-id').first()
        next_id = (latest.id + 1) if latest else 1
        return Response({
            "next_order_id": next_id,
            "round_number": 1,
            "is_existing_order": False
        })

class CheckoutAPIView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    @transaction.atomic
    def post(self, request):
        if request.user.role == 'cashier' and not request.user.is_superuser:
            return Response(
                {"error": "Permission Denied: Cashiers are restricted from placing sales orders."},
                status=status.HTTP_403_FORBIDDEN
            )

        serializer = CheckoutInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        active_day = get_current_active_shift(auto_rotate=True)
        if not active_day:
            return Response({"error": "No active accounting day. Admin must open a shift or enable automatic shifts."}, status=status.HTTP_400_BAD_REQUEST)

        # Anti-Cloning DRM Check
        if not is_system_activated():
            allowed_ids = get_allowed_trial_product_ids()
            for item in data['items']:
                if item['product_id'] not in allowed_ids:
                    return Response(
                        {
                            "error": "license_required",
                            "message": f"Trial mode is limited to the first {TRIAL_MAX_PRODUCTS} products. Please activate this machine to unlock all menu items."
                        },
                        status=status.HTTP_403_FORBIDDEN
                    )

        setting = Setting.objects.first()
        is_auto_settle = bool(setting and setting.auto_settle_orders)
        print_kot_prices = bool(setting and setting.print_price_on_kot)
        manual_table_assignment = bool(setting and setting.manual_table_assignment)
        receipt_font_scale = getattr(setting, 'font_scale', 100) if setting else 100
        skip_printer = bool(request.data.get('skip_printer', False))

        table_id = data.get('table_id') or 0
        is_table_order = table_id > 0
        table = None
        round_number = 1
        sale = None

        if is_table_order:
            table = Table.objects.select_for_update().get(id=table_id)
            is_privileged = (
                request.user.role in ['superadmin', 'admin', 'manager'] or
                request.user.is_superuser
            )

            # Table Locking Validation
            if not is_privileged and request.user.role == 'waitstaff':
                if table.status == 'free':
                    if manual_table_assignment:
                        if table.assigned_staff_id != request.user.id:
                            assigned_name = table.assigned_staff.username if table.assigned_staff else "Unassigned"
                            return Response(
                                {"error": f"Permission Denied: Table {table.name} is assigned to @{assigned_name}."},
                                status=status.HTTP_403_FORBIDDEN
                            )
                elif table.status == 'occupied':
                    # When occupied, table is strictly accessible only to the waiter who opened it!
                    if table.opener_user_id and table.opener_user_id != request.user.id:
                        opener_name = table.opener_user.username if table.opener_user else "another server"
                        return Response(
                            {"error": f"Permission Denied: Table {table.name} is occupied and locked to @{opener_name}."},
                            status=status.HTTP_403_FORBIDDEN
                        )

            # Re-use existing active sale for the table so all rounds share ONE single Order Number
            if table.status == 'occupied' and table.active_order_id:
                sale = Sale.objects.select_for_update().filter(id=table.active_order_id, is_void=False).first()
                if sale:
                    existing_rounds = TableOrder.objects.filter(table=table, is_open=True).count()
                    round_number = max(1, existing_rounds + 1)

        total = Decimal('0.00')
        total_cost = Decimal('0.00')
        sale_items_to_create = []

        if not sale:
            sale = Sale.objects.create(
                user=request.user,
                accounting_day=active_day,
                table=table,
                total=Decimal('0.00'),
                total_cost=Decimal('0.00'),
                paid_amount=Decimal('0.00'),
                payment_method=data.get('payment_method', 'cash'),
                is_paid=is_auto_settle
            )
            if is_table_order:
                table.active_order_id = sale.id

        for item in data['items']:
            product = Product.objects.select_for_update().get(id=item['product_id'])
            qty = Decimal(str(item['qty']))
            price = Decimal(str(item['price']))
            subtotal = qty * price
            
            total += subtotal
            total_cost += (qty * product.cost_price)

            variant = None
            if item.get('variant_id'):
                try:
                    variant = ProductVariant.objects.get(id=item['variant_id'])
                except ProductVariant.DoesNotExist:
                    pass
            
            p_name = f"{product.name} ({variant.variant_name})" if variant else product.name

            deduct_qty = deduct_inventory_for_sale_item(product, variant, qty)

            product.order_count = F('order_count') + 1
            product.save(update_fields=['order_count'])

            sale_items_to_create.append(SaleItem(
                sale=sale,
                product=product,
                variant=variant,
                kitchen=product.kitchen,
                product_name=p_name,
                unit_price=price,
                qty=qty,
                subtotal=subtotal,
                stock_deducted=deduct_qty,
                round_number=round_number
            ))

        SaleItem.objects.bulk_create(sale_items_to_create)
        
        sale.total += total
        sale.total_cost += total_cost
        if is_auto_settle:
            sale.paid_amount += total
        sale.save()

        dest_name = f"Table {table.name}" if is_table_order else "Walk-in"

        if is_table_order:
            TableOrder.objects.create(
                table=table,
                user=request.user,
                sale=sale,
                round_number=round_number,
                is_open=True,
                total=total
            )
            table.status = 'occupied'
            table.running_total += total
            table.opener_user = table.opener_user or request.user
            table.save()

        server_ticket = {
            "order_id": sale.id,
            "round_number": round_number,
            "server": request.user.username,
            "destination": dest_name,
            "created_at": sale.created_at.strftime('%Y-%m-%d %H:%M'),
            "items": [{"name": i.product_name, "receipt_name": i.product_name, "qty": float(i.qty), "price": float(i.unit_price), "subtotal": float(i.subtotal)} for i in sale_items_to_create],
            "total": float(total),
            "is_paid": sale.is_paid
        }

        kitchen_groups = {}
        for item in sale_items_to_create:
            k_id = item.kitchen.id if item.kitchen else 0
            k_name = item.kitchen.name if item.kitchen else (setting.venue_name if setting else "Zemen Lounge")
            k_printer = item.kitchen.printer_target if item.kitchen else ""

            if k_id not in kitchen_groups:
                kitchen_groups[k_id] = {
                    "kitchen_id": k_id,
                    "kitchen_name": k_name,
                    "printer_target": k_printer,
                    "destination": dest_name,
                    "server": request.user.username,
                    "order_id": sale.id,
                    "round_number": round_number,
                    "created_at": sale.created_at.strftime('%Y-%m-%d %H:%M'),
                    "items": []
                }
            kitchen_groups[k_id]["items"].append({
                "name": item.product_name,
                "receipt_name": item.product_name,
                "qty": float(item.qty),
                "price": float(item.unit_price),
                "subtotal": float(item.subtotal)
            })

        venue_name = setting.venue_name if setting else "Zemen POS"

        if not skip_printer:
            for k_group in kitchen_groups.values():
                target = k_group.get('printer_target') or (setting.printer_target if setting else None)
                if target:
                    kot_bytes = build_kitchen_ticket_bytes(
                        venue_name=venue_name,
                        station_name=k_group['kitchen_name'],
                        server_name=request.user.username,
                        items=k_group['items'],
                        table_name=dest_name,
                        order_id=sale.id,
                        round_number=round_number,
                        print_prices=print_kot_prices,
                        font_scale=receipt_font_scale
                    )
                    dispatch_print_in_background(target, kot_bytes)

            if not is_table_order and is_auto_settle and setting and setting.printer_target:
                receipt_bytes = build_customer_receipt_bytes(
                    venue_name=venue_name,
                    table_name=dest_name,
                    server_name=request.user.username,
                    items=[{"name": i.product_name, "receipt_name": i.product_name, "qty": float(i.qty), "price": float(i.unit_price)} for i in sale_items_to_create],
                    total=float(total),
                    paid_amount=float(total),
                    change_due=0.0,
                    payment_method=sale.payment_method,
                    order_id=sale.id,
                    footer_text=setting.footer_text,
                    font_scale=receipt_font_scale
                )
                dispatch_print_in_background(setting.printer_target, receipt_bytes)

        return Response({
            "status": "success",
            "sale_id": sale.id,
            "order_id": sale.id,
            "round_number": round_number,
            "is_paid": sale.is_paid,
            "is_auto_settled": is_auto_settle,
            "is_walkin_queue": not is_table_order and not is_auto_settle,
            "server_ticket": server_ticket,
            "kitchen_tickets": list(kitchen_groups.values())
        })

class WalkinQueueView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        queue_sales = Sale.objects.filter(
            table__isnull=True,
            is_paid=False,
            is_void=False,
            accounting_day__active_status=True
        ).select_related('user').prefetch_related('items__product', 'items__variant').order_by('-created_at')

        data = [
            {
                "id": s.id,
                "created_at": s.created_at,
                "server": s.user.username if s.user else "Staff",
                "server_id": s.user_id,
                "total": float(s.total),
                "items": [
                    {
                        "name": get_canonical_english_name(item),
                        "qty": float(item.qty),
                        "unit_price": float(item.unit_price),
                        "subtotal": float(item.subtotal)
                    }
                    for item in s.items.all()
                ]
            }
            for s in queue_sales
        ]
        return Response(data)

class SettleWalkinView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    @transaction.atomic
    def post(self, request):
        sale_id = request.data.get('sale_id')
        sale = get_object_or_404(Sale, id=sale_id, table__isnull=True)

        if sale.is_void:
            return Response({"error": "Cannot settle a voided order."}, status=status.HTTP_400_BAD_REQUEST)
        if sale.is_paid:
            return Response({"error": "Order is already settled."}, status=status.HTTP_400_BAD_REQUEST)

        payment_method = request.data.get('payment_method', 'cash')
        paid_amount = Decimal(str(request.data.get('paid_amount', sale.total)))

        sale.is_paid = True
        sale.payment_method = payment_method
        sale.paid_amount = paid_amount
        sale.change_amount = max(Decimal('0.00'), paid_amount - sale.total)
        sale.save()

        items_list = []
        for item in sale.items.select_related('product', 'variant'):
            canonical_name = get_canonical_english_name(item)
            items_list.append({
                "name": canonical_name,
                "receipt_name": canonical_name,
                "qty": float(item.qty),
                "price": float(item.unit_price),
                "unit_price": float(item.unit_price),
                "subtotal": float(item.subtotal)
            })

        setting = Setting.objects.first()
        receipt_font_scale = getattr(setting, 'font_scale', 100) if setting else 100
        if setting and setting.auto_print_receipt and setting.printer_target:
            receipt_bytes = build_customer_receipt_bytes(
                venue_name=setting.venue_name,
                table_name="Walk-in",
                server_name=sale.user.username if sale.user else "Staff",
                items=items_list,
                total=float(sale.total),
                paid_amount=float(sale.paid_amount),
                change_due=float(sale.change_amount),
                payment_method=sale.payment_method,
                order_id=sale.id,
                footer_text=setting.footer_text,
                font_scale=receipt_font_scale
            )
            dispatch_print_in_background(setting.printer_target, receipt_bytes)

        return Response({
            "status": "success",
            "message": f"Walk-in Order #{sale.id} settled successfully.",
            "sale_id": sale.id,
            "tableName": "Walk-in",
            "serverName": sale.user.username if sale.user else "Staff",
            "total": float(sale.total),
            "paidAmount": float(sale.paid_amount),
            "changeDue": float(sale.change_amount),
            "paymentMethod": sale.payment_method,
            "items": items_list
        })

class BilliardsCheckoutAPIView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    @transaction.atomic
    def post(self, request):
        if request.user.role == 'cashier' and not request.user.is_superuser:
            return Response(
                {"error": "Permission Denied: Cashiers are restricted from placing sales orders."},
                status=status.HTTP_403_FORBIDDEN
            )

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
            subtotal=amount,
            round_number=1
        )

        return Response({"status": "success", "sale_id": sale.id})

class VoidSaleAPIView(views.APIView):
    permission_classes = [IsAdminUserRole]

    @transaction.atomic
    def post(self, request):
        user = request.user
        is_manager = (user.is_superuser or user.role in ['superadmin', 'admin', 'manager'])
        if not is_manager:
            return Response(
                {"error": "Permission Denied: Waitstaff are not authorized to void orders."},
                status=status.HTTP_403_FORBIDDEN
            )

        sale_id = request.data.get('sale_id')
        reason = request.data.get('reason', '').strip() or "Customer Cancellation / Order Error"
        
        sale = get_object_or_404(Sale, id=sale_id)
        if sale.is_void:
            return Response({"error": "Order has already been voided."}, status=status.HTTP_400_BAD_REQUEST)

        for item in sale.items.all():
            restore_inventory_for_sale_item(item)

        table_cleared = False
        if sale.table:
            table = Table.objects.select_for_update().get(id=sale.table.id)
            TableOrder.objects.filter(sale=sale, is_open=True).update(is_open=False)
            table.running_total = max(Decimal('0.00'), table.running_total - sale.total)
            
            active_orders_exist = table.orders.filter(is_open=True).exists()
            if table.running_total <= Decimal('0.00') or not active_orders_exist:
                table.status = 'free'
                table.running_total = Decimal('0.00')
                table.opener_user = None
                table.active_order_id = None
                table_cleared = True
            table.save()

        sale.is_void = True
        sale.void_reason = reason
        sale.voided_by = user
        sale.voided_at = timezone.now()
        sale.save()

        Log.objects.create(
            user=user,
            action=f"VOID_ORDER_{sale.id}",
            meta=f"Order #{sale.id} ({sale.total} Nfk) voided by @{user.username}. Reason: {reason}."
        )

        return Response({
            "status": "success",
            "message": f"Order #{sale.id} voided successfully and stock restored.",
            "sale_id": sale.id,
            "is_void": True,
            "void_reason": sale.void_reason,
            "table_cleared": table_cleared
        })

class MyShiftSalesView(views.APIView):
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
        completed_sales = user_sales.filter(is_void=False, is_paid=True)
        voided_sales = user_sales.filter(is_void=True)

        total_sales = float(completed_sales.aggregate(val=Sum('total'))['val'] or 0)
        order_count = completed_sales.count()
        avg_ticket = round(total_sales / order_count, 2) if order_count > 0 else 0.0
        void_count = voided_sales.count()
        void_amount = float(voided_sales.aggregate(val=Sum('total'))['val'] or 0)

        items_qs = (
            SaleItem.objects.filter(sale__in=completed_sales)
            .select_related('product', 'variant')
        )
        items_map = {}
        for item in items_qs:
            eng_name = get_canonical_english_name(item)
            u_price = float(item.unit_price)
            key = (eng_name, u_price)
            if key not in items_map:
                items_map[key] = {
                    "name": eng_name,
                    "unit_price": u_price,
                    "quantity": 0.0,
                    "total_price": 0.0
                }
            items_map[key]["quantity"] += float(item.qty)
            items_map[key]["total_price"] += float(item.subtotal)

        items_sold = sorted(items_map.values(), key=lambda x: x['total_price'], reverse=True)

        orders_qs = user_sales.select_related('table').prefetch_related('items__product', 'items__variant').order_by('-created_at')
        orders_data = [
            {
                "id": sale.id,
                "created_at": sale.created_at,
                "destination": f"Table {sale.table.name}" if sale.table else "Walk-in Queue" if not sale.is_paid else "Walk-in",
                "payment_method": sale.payment_method,
                "total": float(sale.total),
                "is_paid": sale.is_paid,
                "is_void": sale.is_void,
                "void_reason": sale.void_reason,
                "items": [
                    {
                        "name": get_canonical_english_name(item),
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

class CashierShiftSummaryView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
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
                "totals": {
                    "total_cash": 0.0,
                    "total_card": 0.0,
                    "total_transfer": 0.0,
                    "grand_total": 0.0,
                    "orders_count": 0,
                    "void_count": 0,
                    "void_amount": 0.0
                },
                "employees": []
            })

        shift_sales = Sale.objects.filter(accounting_day=shift)
        completed_sales = shift_sales.filter(is_void=False, is_paid=True)
        voided_sales = shift_sales.filter(is_void=True)

        cash_sales = completed_sales.filter(payment_method__iexact='cash')
        card_sales = completed_sales.filter(payment_method__iexact='card')
        transfer_sales = completed_sales.filter(payment_method__in=['transfer', 'bank', 'mobile'])

        total_cash = float(cash_sales.aggregate(val=Sum('total'))['val'] or 0)
        total_card = float(card_sales.aggregate(val=Sum('total'))['val'] or 0)
        total_transfer = float(transfer_sales.aggregate(val=Sum('total'))['val'] or 0)
        grand_total = float(completed_sales.aggregate(val=Sum('total'))['val'] or 0)
        total_orders = completed_sales.count()
        total_voids = voided_sales.count()
        void_amount = float(voided_sales.aggregate(val=Sum('total'))['val'] or 0)

        user_ids = shift_sales.exclude(user__isnull=True).values_list('user_id', flat=True).distinct()
        users = User.objects.filter(id__in=user_ids)

        employees_list = []
        for u in users:
            u_completed = completed_sales.filter(user=u)
            u_voided = voided_sales.filter(user=u)

            u_cash = float(u_completed.filter(payment_method__iexact='cash').aggregate(val=Sum('total'))['val'] or 0)
            u_card = float(u_completed.filter(payment_method__iexact='card').aggregate(val=Sum('total'))['val'] or 0)
            u_trans = float(u_completed.filter(payment_method__in=['transfer', 'bank', 'mobile']).aggregate(val=Sum('total'))['val'] or 0)
            u_grand = float(u_completed.aggregate(val=Sum('total'))['val'] or 0)
            u_void_amt = float(u_voided.aggregate(val=Sum('total'))['val'] or 0)

            orders_for_user = shift_sales.filter(user=u).select_related('table').prefetch_related('items__product', 'items__variant').order_by('-created_at')
            u_orders = [
                {
                    "id": s.id,
                    "created_at": s.created_at,
                    "destination": f"Table {s.table.name}" if s.table else "Walk-in",
                    "payment_method": s.payment_method,
                    "total": float(s.total),
                    "is_paid": s.is_paid,
                    "is_void": s.is_void,
                    "void_reason": s.void_reason,
                    "items": [
                        {
                            "name": get_canonical_english_name(item),
                            "qty": float(item.qty),
                            "unit_price": float(item.unit_price),
                            "subtotal": float(item.subtotal),
                        }
                        for item in s.items.all()
                    ]
                }
                for s in orders_for_user
            ]

            employees_list.append({
                "id": u.id,
                "username": u.username,
                "role": u.role,
                "cash_total": u_cash,
                "card_total": u_card,
                "transfer_total": u_trans,
                "total_amount": u_grand,
                "orders_count": u_completed.count(),
                "void_count": u_voided.count(),
                "void_amount": u_void_amt,
                "orders": u_orders
            })

        employees_list.sort(key=lambda x: x['cash_total'], reverse=True)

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
            "totals": {
                "total_cash": total_cash,
                "total_card": total_card,
                "total_transfer": total_transfer,
                "grand_total": grand_total,
                "orders_count": total_orders,
                "void_count": total_voids,
                "void_amount": void_amount
            },
            "employees": employees_list
        })
