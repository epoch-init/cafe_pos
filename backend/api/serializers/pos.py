import json
from rest_framework import serializers
from django.db import transaction
from api.models import Category, Product, ProductVariant, InventoryItem, InventoryMapping, Kitchen
from api.services.drm_service import is_system_activated, TRIAL_MAX_VARIANTS_PER_PRODUCT

class KitchenSerializer(serializers.ModelSerializer):
    class Meta:
        model = Kitchen
        fields = '__all__'

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'

class ProductVariantSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)

    class Meta:
        model = ProductVariant
        fields = ['id', 'variant_name', 'variant_name_ti', 'variant_price', 'shots_per_variant']

class InventoryItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryItem
        fields = '__all__'

class InventoryMappingSerializer(serializers.ModelSerializer):
    product_name = serializers.ReadOnlyField(source='product.name')
    variant_name = serializers.ReadOnlyField(source='variant.variant_name')
    inventory_item_name = serializers.ReadOnlyField(source='inventory_item.item_name')
    inventory_item_unit = serializers.ReadOnlyField(source='inventory_item.unit')
    inventory_item_cost = serializers.ReadOnlyField(source='inventory_item.unit_cost')

    class Meta:
        model = InventoryMapping
        fields = '__all__'

class ProductSerializer(serializers.ModelSerializer):
    variants = ProductVariantSerializer(many=True, required=False)
    inventory_mappings = InventoryMappingSerializer(many=True, read_only=True)
    category_name = serializers.ReadOnlyField(source='category.name')
    kitchen_name = serializers.ReadOnlyField(source='kitchen.name')

    class Meta:
        model = Product
        fields = '__all__'

    def to_internal_value(self, data):
        if hasattr(data, 'getlist') or isinstance(data, dict):
            mutable_data = data.dict() if hasattr(data, 'dict') else dict(data)
            variants_raw = mutable_data.get('variants')
            if isinstance(variants_raw, str):
                try:
                    mutable_data['variants'] = json.loads(variants_raw)
                except Exception:
                    mutable_data['variants'] = []
            return super().to_internal_value(mutable_data)
        return super().to_internal_value(data)

    def validate_variants(self, value):
        if not is_system_activated() and len(value) > TRIAL_MAX_VARIANTS_PER_PRODUCT:
            raise serializers.ValidationError(
                f"Trial version is limited to {TRIAL_MAX_VARIANTS_PER_PRODUCT} portions per product. Please activate the software."
            )
        return value

    @transaction.atomic
    def create(self, validated_data):
        variants_data = validated_data.pop('variants', [])
        product = Product.objects.create(**validated_data)
        for v in variants_data:
            v.pop('id', None)
            ProductVariant.objects.create(product=product, **v)
        return product

    @transaction.atomic
    def update(self, instance, validated_data):
        variants_data = validated_data.pop('variants', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if variants_data is not None:
            existing_variants = {v.id: v for v in instance.variants.all()}
            keep_ids = set()

            for v in variants_data:
                v_id = v.get('id')
                if v_id and v_id in existing_variants:
                    variant_obj = existing_variants[v_id]
                    variant_obj.variant_name = v.get('variant_name', variant_obj.variant_name)
                    variant_obj.variant_name_ti = v.get('variant_name_ti', variant_obj.variant_name_ti)
                    variant_obj.variant_price = v.get('variant_price', variant_obj.variant_price)
                    variant_obj.shots_per_variant = v.get('shots_per_variant', variant_obj.shots_per_variant)
                    variant_obj.save()
                    keep_ids.add(v_id)
                else:
                    v.pop('id', None)
                    new_var = ProductVariant.objects.create(product=instance, **v)
                    keep_ids.add(new_var.id)

            for old_id, old_obj in existing_variants.items():
                if old_id not in keep_ids:
                    old_obj.delete()

        return instance
