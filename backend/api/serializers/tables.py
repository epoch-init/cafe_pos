from rest_framework import serializers
from api.models import Table, TableOrder, Setting

class TableOrderSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source='user.username')
    
    class Meta:
        model = TableOrder
        fields = '__all__'

class TableSerializer(serializers.ModelSerializer):
    opener_username = serializers.ReadOnlyField(source='opener_user.username')
    opener_id = serializers.ReadOnlyField(source='opener_user.id')
    assigned_staff_username = serializers.ReadOnlyField(source='assigned_staff.username')
    assigned_staff_id = serializers.ReadOnlyField(source='assigned_staff.id')
    can_manage = serializers.SerializerMethodField()

    class Meta:
        model = Table
        fields = '__all__'

    def get_can_manage(self, obj):
        request = self.context.get('request')
        if not request or not request.user or not request.user.is_authenticated:
            return False
        user = request.user
        if user.is_superuser or user.role in ['admin', 'manager']:
            return True

        setting = Setting.objects.first()
        manual_assignment = bool(setting and setting.manual_table_assignment)

        if manual_assignment:
            # If assignment mode is active, waitstaff can only manage if assigned
            return obj.assigned_staff_id == user.id

        # If assignment mode is off, any waitstaff can order/manage
        return True
