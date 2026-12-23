from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from decimal import Decimal, InvalidOperation
from django.contrib.auth import get_user_model
from api.models import Salary, SalaryAdjustment
from api.serializers.hr import HRUserSerializer, SalarySerializer, SalaryAdjustmentSerializer
from api.permissions import IsProductAndStaffManager

User = get_user_model()

class HRUserViewSet(viewsets.ModelViewSet):
    """
    Staff Onboarding & Management Endpoint:
    Super-Admins, Admins, and Cashiers have full CRUD access over staff accounts.
    """
    queryset = User.objects.all().select_related('salary').order_by('username')
    serializer_class = HRUserSerializer
    permission_classes = [IsProductAndStaffManager]

    def perform_create(self, serializer):
        user = serializer.save()
        user.is_staff = False  # Keep staff created in POS strictly off Django admin
        user.set_unusable_password()
        user.save()

class SalaryViewSet(viewsets.ModelViewSet):
    queryset = Salary.objects.all()
    serializer_class = SalarySerializer
    permission_classes = [IsProductAndStaffManager]

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def adjust(self, request, pk=None):
        salary = self.get_object()
        adj_type = request.data.get('type')
        try:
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

        SalaryAdjustment.objects.create(
            user=salary.user,
            type=adj_type,
            amount=amount,
            description=description
        )
        return Response({'status': 'success', 'message': f'{adj_type.capitalize()} recorded successfully.'})

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def finalize(self, request, pk=None):
        salary = self.get_object()
        salary.current_debt = Decimal('0.00')
        salary.current_bonus = Decimal('0.00')
        salary.save()
        SalaryAdjustment.objects.create(
            user=salary.user,
            type='payment',
            amount=Decimal('0.00'),
            description='Final Monthly Salary Payment (Balances Reset)'
        )
        return Response({'status': 'success', 'message': 'Payment finalized and balances reset.'})

class SalaryAdjustmentViewSet(viewsets.ModelViewSet):
    queryset = SalaryAdjustment.objects.all().order_by('-adjustment_date')
    serializer_class = SalaryAdjustmentSerializer
    permission_classes = [IsProductAndStaffManager]
