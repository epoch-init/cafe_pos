from rest_framework import viewsets
from api.models import AccountingDay, Expense
from api.serializers import AccountingDaySerializer, ExpenseSerializer
from api.permissions import IsAdminUserRole, IsCashierOrAdmin

class AccountingDayViewSet(viewsets.ModelViewSet):
    queryset = AccountingDay.objects.all().order_by('-datetime_opened')
    serializer_class = AccountingDaySerializer
    permission_classes = [IsAdminUserRole]

class ExpenseViewSet(viewsets.ModelViewSet):
    queryset = Expense.objects.all().select_related('created_by')
    serializer_class = ExpenseSerializer
    permission_classes = [IsAdminUserRole]

    def perform_create(self, serializer):
        # Automatically attach the user who created the expense
        serializer.save(created_by=self.request.user)
