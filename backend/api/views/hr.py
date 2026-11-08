from rest_framework import viewsets
from api.models import Employee, Salary, SalaryAdjustment
from api.serializers import EmployeeSerializer, SalarySerializer, SalaryAdjustmentSerializer
from api.permissions import IsAdminUserRole

class EmployeeViewSet(viewsets.ModelViewSet):
    queryset = Employee.objects.all().select_related('salary')
    serializer_class = EmployeeSerializer
    permission_classes = [IsAdminUserRole] # Only Admin manages HR

class SalaryViewSet(viewsets.ModelViewSet):
    queryset = Salary.objects.all()
    serializer_class = SalarySerializer
    permission_classes = [IsAdminUserRole]

class SalaryAdjustmentViewSet(viewsets.ModelViewSet):
    queryset = SalaryAdjustment.objects.all()
    serializer_class = SalaryAdjustmentSerializer
    permission_classes = [IsAdminUserRole]
