from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Sum
from django.contrib.auth import get_user_model
from decimal import Decimal
from api.models import Table, TableOrder, SaleItem
from api.serializers.tables import TableSerializer
from api.permissions import IsCashierOrAdmin, IsSuperAdminUser

User = get_user_model()

class TableViewSet(viewsets.ModelViewSet):
    queryset = Table.objects.all().order_by('name')
    serializer_class = TableSerializer

    def get_permissions(self):
        # Adding or deleting physical tables is restricted to Super-Admin
        if self.action in ['create', 'destroy']:
            return [IsSuperAdminUser()]
        return [IsCashierOrAdmin()]

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['request'] = self.request
        return context

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def transfer_table(self, request, pk=None):
        table = self.get_object()
        user = request.user

        if table.status != 'occupied':
            return Response({"error": "Only occupied tables can be transferred."}, status=status.HTTP_400_BAD_REQUEST)

        is_authorized = (
            user.is_superuser or
            user.role in ['superadmin', 'admin', 'manager'] or
            table.opener_user_id == user.id
        )
        if not is_authorized:
            return Response(
                {"error": "Permission Denied: Only the assigned waiter or a manager can transfer this table."},
                status=status.HTTP_403_FORBIDDEN
            )

        target_user_id = request.data.get('target_user_id')
        if not target_user_id:
            return Response({"error": "target_user_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            target_user = User.objects.get(id=target_user_id, is_active_user=True, is_active=True)
        except User.DoesNotExist:
            return Response({"error": "Target staff member not found or inactive."}, status=status.HTTP_404_NOT_FOUND)

        prev_opener_name = table.opener_user.username if table.opener_user else "Unassigned"
        table.opener_user = target_user
        table.save()

        table.orders.filter(is_open=True).update(user=target_user)

        return Response({
            "status": "success",
            "message": f"Table {table.name} successfully transferred from {prev_opener_name} to {target_user.username}.",
            "new_opener": target_user.username,
            "new_opener_id": target_user.id
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def settle_payment(self, request, pk=None):
        """
        Finalizes all sub-orders on the table, aggregates all consumed items
        for the customer receipt, marks sales paid, and frees the table.
        """
        table = self.get_object()
        user = request.user

        if table.status == 'free':
            return Response({"error": "Table is already free."}, status=status.HTTP_400_BAD_REQUEST)

        if user.role == 'waitstaff' and table.opener_user_id != user.id and not user.is_superuser:
            return Response(
                {"error": "Permission Denied: Only the assigned server, Cashier, or Manager can settle this table."},
                status=status.HTTP_403_FORBIDDEN
            )

        open_orders = table.orders.filter(is_open=True)
        if not open_orders.exists():
            return Response({"error": "No open orders found for this table."}, status=status.HTTP_400_BAD_REQUEST)

        payment_method = request.data.get('payment_method', 'cash')
        paid_amount = Decimal(str(request.data.get('paid_amount', table.running_total)))

        # Aggregate all items sold across all rounds on this table for the final receipt
        sale_ids = [order.sale_id for order in open_orders if order.sale_id]
        sale_items = SaleItem.objects.filter(sale_id__in=sale_ids)

        items_summary = (
            sale_items.values('product_name', 'unit_price')
            .annotate(qty=Sum('qty'), subtotal=Sum('subtotal'))
            .order_by('product_name')
        )
        items_list = [
            {
                'name': item['product_name'],
                'receipt_name': item['product_name'],
                'qty': float(item['qty']),
                'unit_price': float(item['unit_price']),
                'price': float(item['unit_price']),
                'subtotal': float(item['subtotal'])
            }
            for item in items_summary
        ]

        # Mark all open sales for this table as paid
        for order in open_orders:
            if order.sale:
                order.sale.is_paid = True
                order.sale.payment_method = payment_method
                order.sale.save()
            order.is_open = False
            order.save()

        final_total = float(table.running_total)
        subtotal = round(final_total / 1.15, 2)
        tax_amount = round(final_total - subtotal, 2)

        opener_name = table.opener_user.username if table.opener_user else user.username

        # Free the table
        table.status = 'free'
        table.running_total = Decimal('0.00')
        table.opener_user = None
        table.active_order_id = None
        table.save()

        return Response({
            "status": "success", 
            "message": f"Table {table.name} settled and freed.",
            "table_name": f"Table {table.name}",
            "server": opener_name,
            "final_total": final_total,
            "subtotal": subtotal,
            "tax": tax_amount,
            "payment_method": payment_method,
            "paid_amount": float(paid_amount),
            "items": items_list
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def close_table(self, request, pk=None):
        return self.settle_payment(request, pk)
