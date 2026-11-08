from rest_framework import serializers
from api.models import Employee, Salary, SalaryAdjustment

class SalarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Salary
        fields = '__all__'
        read_only_fields = ['current_debt', 'current_bonus']

class EmployeeSerializer(serializers.ModelSerializer):
    salary = SalarySerializer(read_only=True)

    class Meta:
        model = Employee
        fields = '__all__'

class SalaryAdjustmentSerializer(serializers.ModelSerializer):
    employee_name = serializers.ReadOnlyField(source='employee.name')

    class Meta:
        model = SalaryAdjustment
        fields = '__all__'
