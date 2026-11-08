from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from api.models import Table, TableOrder
from api.serializers.tables import TableSerializer
from api.permissions import IsCashierOrAdmin

class TableViewSet(viewsets.ModelViewSet):
    queryset = Table.objects.all().order_by('name')
    serializer_class = TableSerializer
    permission_classes = [IsCashierOrAdmin]

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def close_table(self, request, pk=None):
        """ Closes an open tab on a table """
        table = self.get_object()
        
        if table.status == 'free':
            return Response({"error": "Table is already free."}, status=status.HTTP_400_BAD_REQUEST)

        open_orders = table.orders.filter(is_open=True)
        if not open_orders.exists():
            return Response({"error": "No open orders found for this table."}, status=status.HTTP_400_BAD_REQUEST)

        # Aggregate items for final receipt if needed (could be done on frontend too)
        
        # Mark orders as closed and free the table
        open_orders.update(is_open=False)
        table.status = 'free'
        table.running_total = 0.00
        table.opener_user = None
        table.active_order_id = None
        table.save()

        return Response({"status": "success", "message": "Table closed and tab finalized."})
