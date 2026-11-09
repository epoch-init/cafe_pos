from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from decimal import Decimal, InvalidOperation
from api.models import Employee, Salary, SalaryAdjustment
from api.serializers import EmployeeSerializer, SalarySerializer, SalaryAdjustmentSerializer
from api.permissions import IsAdminUserRole

class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = Employee.objects.all().select_related('salary')
    serializer_class = EmployeeSerializer
    permission_classes = [IsAdminUserRole]

class SalaryViewSet(viewsets.ModelViewSet):
    queryset = Salary.objects.all()
    serializer_class = SalarySerializer
    permission_classes = [IsAdminUserRole]

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def adjust(self, request, pk=None):
        """Records a debt or bonus and updates the running balance."""
        salary = self.get_object()
        adj_type = request.data.get('type')
        
        try:
            # Safely cast to Decimal instead of float to prevent Python TypeError
            amount = Decimal(str(request.data.get('amount', '0')))
        except InvalidOperation:
            return Response({'error': 'Invalid amount.'}, status=status.HTTP_400_BAD_REQUEST)

        description = request.data.get('description', '')
        
        if amount <= 0 or adj_type not in ['debt', 'bonus']:
            return Response({'error': 'Invalid adjustment type or amount.'}, status=status.HTTP_400_BAD_REQUEST)
            
        if adj_type == 'debt':
            salary.current_debt += amount
        elif adj_type == 'bonus':
            salary.current_bonus += amount
        salary.save()
        
        # Log the adjustment in the history table
        SalaryAdjustment.objects.create(
            employee=salary.employee,
            type=adj_type,
            amount=amount,
            description=description
        )
        return Response({'status': 'success', 'message': f'{adj_type.capitalize()} recorded successfully.'})

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def finalize(self, request, pk=None):
        """Finalizes the monthly payout and resets debt/bonus balances to zero."""
        salary = self.get_object()
        
        # Reset balances for the next month
        salary.current_debt = Decimal('0.00')
        salary.current_bonus = Decimal('0.00')
        salary.save()
        
        # Log the payout action
        SalaryAdjustment.objects.create(
            employee=salary.employee,
            type='payment',
            amount=Decimal('0.00'), # Simplified
            description='Final Monthly Salary Payment (Balances Reset)'
        )
        return Response({'status': 'success', 'message': 'Payment finalized and balances reset.'})

class SalaryAdjustmentViewSet(viewsets.ModelViewSet):
    queryset = SalaryAdjustment.objects.all().order_by('-adjustment_date')
    serializer_class = SalaryAdjustmentSerializer
    permission_classes = [IsAdminUserRole]
