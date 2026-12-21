from rest_framework import serializers
from api.models import AccountingDay, Expense, ShiftSchedule

class ShiftScheduleSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShiftSchedule
        fields = '__all__'

    def validate(self, attrs):
        start_time = attrs.get('start_time') or (self.instance.start_time if self.instance else None)
        end_time = attrs.get('end_time') or (self.instance.end_time if self.instance else None)
        end_day_offset = attrs.get('end_day_offset', self.instance.end_day_offset if self.instance else 0)

        if start_time and end_time:
            # If same-day (offset == 0), start_time MUST be strictly before end_time
            if end_day_offset == 0 and start_time >= end_time:
                raise serializers.ValidationError({
                    "non_field_errors": [
                        f"Logical Error: A same-day shift cannot start at {start_time.strftime('%H:%M')} and end at {end_time.strftime('%H:%M')}. "
                        "For overnight shifts that end the following morning, select 'Next Day (+1 Day)'."
                    ]
                })

        return attrs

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
