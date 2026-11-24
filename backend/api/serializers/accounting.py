from rest_framework import serializers
from api.models import AccountingDay, Expense, ShiftSchedule

class ShiftScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShiftSchedule
        fields = '__all__'

class AccountingDaySerializer(serializers.ModelSerializer):
    schedule_name = serializers.ReadOnlyField(source='schedule.name')

    class Meta:
        model = AccountingDay
        fields = '__all__'

class ExpenseSerializer(serializers.ModelSerializer):
    created_by_username = serializers.ReadOnlyField(source='created_by.username')

    class Meta:
        model = Expense
        fields = '__all__'
        read_only_fields = ['created_by']
