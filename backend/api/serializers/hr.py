from rest_framework import serializers
from django.contrib.auth import get_user_model
from api.models import Salary, SalaryAdjustment

User = get_user_model()

class SalarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Salary
        fields = '__all__'
        read_only_fields = ['current_debt', 'current_bonus']

class HRUserSerializer(serializers.ModelSerializer):
    salary = SalarySerializer(read_only=True)

    class Meta:
        model = User
        fields = ['id', 'username', 'role', 'is_active_user', 'pin', 'salary']
        extra_kwargs = {
            'pin': {'write_only': True} 
        }

class SalaryAdjustmentSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source='user.username')

    class Meta:
        model = SalaryAdjustment
        fields = '__all__'
