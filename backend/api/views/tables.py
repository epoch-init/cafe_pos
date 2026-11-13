from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from decimal import Decimal
from api.models import Table, TableOrder
from api.serializers.tables import TableSerializer
from api.permissions import IsCashierOrAdmin

class TableViewSet(viewsets.ModelViewSet):
    queryset = Table.objects.all().order_by('name')
    serializer_class = TableSerializer
    permission_classes = [IsCashierOrAdmin]

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def settle_payment(self, request, pk=None):
        """Finalizes all sub-orders on the table, marks sales paid, and frees the table."""
        table = self.get_object()
        
        if table.status == 'free':
            return Response({"error": "Table is already free."}, status=status.HTTP_400_BAD_REQUEST)

        open_orders = table.orders.filter(is_open=True)
        if not open_orders.exists():
            return Response({"error": "No open orders found for this table."}, status=status.HTTP_400_BAD_REQUEST)

        payment_method = request.data.get('payment_method', 'cash')
        paid_amount = Decimal(str(request.data.get('paid_amount', table.running_total)))
        
        # Mark all open sales for this table as paid
        for order in open_orders:
            if order.sale:
                order.sale.is_paid = True
                order.sale.payment_method = payment_method
                order.sale.save()
            order.is_open = False
            order.save()

        final_total = table.running_total

        # Free the table
        table.status = 'free'
        table.running_total = Decimal('0.00')
        table.opener_user = None
        table.active_order_id = None
        table.save()

        return Response({
            "status": "success", 
            "message": f"Table {table.name} settled and freed.",
            "final_total": float(final_total),
            "payment_method": payment_method,
            "paid_amount": float(paid_amount)
        })

    # Alias close_table to settle_payment for backwards compatibility with tests
    @action(detail=True, methods=['post'])
    @transaction.atomic
    def close_table(self, request, pk=None):
        return self.settle_payment(request, pk)
