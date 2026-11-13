from rest_framework import serializers
from api.models import Category, Product, ProductVariant, InventoryItem, InventoryMapping, Kitchen

class KitchenSerializer(serializers.ModelSerializer):
    class Meta:
        model = Kitchen
        fields = '__all__'

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'

class ProductVariantSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductVariant
        fields = '__all__'

class ProductSerializer(serializers.ModelSerializer):
    variants = ProductVariantSerializer(many=True, read_only=True)
    category_name = serializers.ReadOnlyField(source='category.name')
    kitchen_name = serializers.ReadOnlyField(source='kitchen.name')

    class Meta:
        model = Product
        fields = '__all__'

class InventoryItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryItem
        fields = '__all__'

class InventoryMappingSerializer(serializers.ModelSerializer):
    product_name = serializers.ReadOnlyField(source='product.name')
    inventory_item_name = serializers.ReadOnlyField(source='inventory_item.item_name')

    class Meta:
        model = InventoryMapping
        fields = '__all__'
