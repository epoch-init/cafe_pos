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
        if user.is_superuser or user.role in ['superadmin', 'admin', 'manager']:
            return True

        # When free: check assignment mode
        if obj.status == 'free':
            setting = Setting.objects.first()
            if setting and setting.manual_table_assignment:
                return obj.assigned_staff_id == user.id
            return True

        # When occupied: strictly only the opener can manage and add rounds
        return obj.opener_user_id == user.id
