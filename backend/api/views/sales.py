from rest_framework import views, viewsets, status
from rest_framework.response import Response
from django.db import transaction
from django.shortcuts import get_object_or_404
from api.models import Sale, SaleItem, Product, ProductVariant, Table, TableOrder, AccountingDay
from api.serializers.sales import SaleSerializer, CheckoutInputSerializer, BilliardsCheckoutSerializer
from api.permissions import IsCashierOrAdmin, IsAdminUserRole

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

        active_day = AccountingDay.objects.filter(active_status=True).last()
        if not active_day:
            return Response({"error": "No active accounting day. Admin must open a shift."}, status=status.HTTP_400_BAD_REQUEST)

        total = 0
        total_cost = 0
        sale_items_to_create = []

        sale = Sale.objects.create(
            user=request.user,
            accounting_day=active_day,
            total=0, total_cost=0, paid_amount=0,
            payment_method=data.get('payment_method', 'cash')
        )

        for item in data['items']:
            product = Product.objects.select_for_update().get(id=item['product_id'])
            qty = item['qty']
            price = item['price']
            subtotal = qty * price
            
            total += subtotal
            total_cost += (qty * product.cost_price)

            # Determine stock deduction using advanced Variant logic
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
            
            # Reduce stock in DB
            product.stock_quantity -= deduct_qty
            product.save()

            sale_items_to_create.append(SaleItem(
                sale=sale,
                product=product,
                variant=variant,
                product_name=item['receipt_name'],
                unit_price=price,
                qty=qty,
                subtotal=subtotal,
                stock_deducted=deduct_qty # Track exactly what was deducted for easy voiding
            ))

        SaleItem.objects.bulk_create(sale_items_to_create)
        
        sale.total = total
        sale.paid_amount = total
        sale.total_cost = total_cost
        sale.save()

        # Handle Tab / Table Logic
        table_id = data.get('table_id', 0)
        if table_id > 0:
            table = Table.objects.select_for_update().get(id=table_id)
            
            # Security Check: Only opener can add to table
            if table.status == 'occupied' and table.opener_user != request.user and request.user.role != 'admin':
                raise Exception("Permission Denied. Only the opener can add to this tab.")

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

        return Response({"status": "success", "sale_id": sale.id})


class BilliardsCheckoutAPIView(views.APIView):
    permission_classes = [IsCashierOrAdmin]

    @transaction.atomic
    def post(self, request):
        serializer = BilliardsCheckoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        active_day = AccountingDay.objects.filter(active_status=True).last()
        if not active_day:
            return Response({"error": "No active accounting day."}, status=status.HTTP_400_BAD_REQUEST)

        amount = data['amount']
        
        sale = Sale.objects.create(
            user=request.user,
            accounting_day=active_day,
            total=amount, paid_amount=amount, total_cost=0
        )

        SaleItem.objects.create(
            sale=sale,
            product=None, # Billiards isn't a strict product
            product_name=f"Billiards - {data['mode'].capitalize()} ({data['minutes']} min)",
            unit_price=amount,
            qty=1,
            subtotal=amount
        )

        return Response({"status": "success", "sale_id": sale.id})


class VoidSaleAPIView(views.APIView):
    permission_classes = [IsAdminUserRole] # Voids are strictly admin

    @transaction.atomic
    def post(self, request):
        sale_id = request.data.get('sale_id')
        sale = get_object_or_404(Sale, id=sale_id, is_void=False)
        
        # Restore stock using the explicitly tracked stock_deducted field
        for item in sale.items.all():
            if item.product:
                product = Product.objects.select_for_update().get(id=item.product.id)
                product.stock_quantity += item.stock_deducted
                product.save()

        sale.is_void = True
        sale.save()

        return Response({"status": "success", "message": f"Sale #{sale.id} successfully voided and stock restored."})
