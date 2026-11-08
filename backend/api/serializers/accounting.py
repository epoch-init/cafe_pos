from rest_framework import serializers
from api.models import AccountingDay, Expense

class AccountingDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = AccountingDay
        fields = '__all__'

class ExpenseSerializer(serializers.ModelSerializer):
    created_by_username = serializers.ReadOnlyField(source='created_by.username')

    class Meta:
        model = Expense
        fields = '__all__'
        read_only_fields = ['created_by']
