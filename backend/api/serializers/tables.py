from rest_framework import serializers
from api.models import Table, TableOrder

class TableOrderSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source='user.username')
    
    class Meta:
        model = TableOrder
        fields = '__all__'

class TableSerializer(serializers.ModelSerializer):
    opener_username = serializers.ReadOnlyField(source='opener_user.username')
    opener_id = serializers.ReadOnlyField(source='opener_user.id')
    can_manage = serializers.SerializerMethodField()

    class Meta:
        model = Table
        fields = '__all__'

    def get_can_manage(self, obj):
        request = self.context.get('request')
        if not request or not request.user or not request.user.is_authenticated:
            return False
        user = request.user
        if user.is_superuser or user.role in ['admin', 'manager', 'cashier']:
            return True
        if obj.status == 'free':
            return True
        return obj.opener_user_id == user.id
