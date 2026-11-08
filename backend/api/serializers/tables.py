from rest_framework import serializers
from api.models import Table, TableOrder

class TableOrderSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source='user.username')
    
    class Meta:
        model = TableOrder
        fields = '__all__'

class TableSerializer(serializers.ModelSerializer):
    opener_username = serializers.ReadOnlyField(source='opener_user.username')
    
    class Meta:
        model = Table
        fields = '__all__'
