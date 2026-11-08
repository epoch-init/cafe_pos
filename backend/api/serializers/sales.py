from rest_framework import serializers
from api.models import Sale, SaleItem

class SaleItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleItem
        fields = '__all__'

class SaleSerializer(serializers.ModelSerializer):
    items = SaleItemSerializer(many=True, read_only=True)
    cashier = serializers.ReadOnlyField(source='user.username')

    class Meta:
        model = Sale
        fields = '__all__'

class CartItemInputSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    variant_id = serializers.IntegerField(required=False, allow_null=True, default=0)
    name = serializers.CharField()
    receipt_name = serializers.CharField()
    qty = serializers.DecimalField(max_digits=10, decimal_places=2)
    price = serializers.DecimalField(max_digits=10, decimal_places=2)

class CheckoutInputSerializer(serializers.Serializer):
    items = CartItemInputSerializer(many=True)
    table_id = serializers.IntegerField(required=False, allow_null=True, default=0)
    payment_method = serializers.CharField(default='cash')

class BilliardsCheckoutSerializer(serializers.Serializer):
    mode = serializers.CharField() # e.g., stecca, boccetta
    minutes = serializers.IntegerField()
    amount = serializers.DecimalField(max_digits=10, decimal_places=2)
