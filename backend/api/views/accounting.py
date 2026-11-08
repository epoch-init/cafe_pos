from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from django.db import transaction
from api.models import AccountingDay, Expense
from api.serializers.accounting import AccountingDaySerializer, ExpenseSerializer
from api.permissions import IsAdminUserRole, IsCashierOrAdmin

class AccountingDayViewSet(viewsets.ModelViewSet):
    queryset = AccountingDay.objects.all().order_by('-datetime_opened')
    serializer_class = AccountingDaySerializer
    permission_classes = [IsAdminUserRole]

    @action(detail=False, methods=['post'])
    @transaction.atomic
    def close_active_day(self, request):
        active_day = AccountingDay.objects.filter(active_status=True).last()
        if not active_day:
            return Response({'error': 'No active accounting day found.'}, status=status.HTTP_400_BAD_REQUEST)
            
        # Close current day
        active_day.active_status = False
        active_day.datetime_closed = timezone.now()
        active_day.save()
        
        # Immediately open a new one
        new_day = AccountingDay.objects.create(active_status=True)
        
        return Response({
            'status': 'success',
            'closed_day_id': active_day.id,
            'new_active_day_id': new_day.id
        })

class ExpenseViewSet(viewsets.ModelViewSet):
    queryset = Expense.objects.all().select_related('created_by')
    serializer_class = ExpenseSerializer
    permission_classes = [IsAdminUserRole]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)
