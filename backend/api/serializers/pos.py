import json
from rest_framework import serializers
from django.db import transaction
from api.models import Category, Product, ProductVariant, InventoryItem, InventoryMapping, Kitchen, StockTransaction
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

class StockTransactionSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source='user.username')
    item_name = serializers.ReadOnlyField(source='inventory_item.item_name')
    unit = serializers.ReadOnlyField(source='inventory_item.unit')

    class Meta:
        model = StockTransaction
        fields = '__all__'

class InventoryItemSerializer(serializers.ModelSerializer):
    recent_transactions = StockTransactionSerializer(source='transactions', many=True, read_only=True)

    class Meta:
        model = InventoryItem
        fields = '__all__'

class InventoryMappingSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(required=False)
    product_name = serializers.ReadOnlyField(source='product.name')
    variant_name = serializers.ReadOnlyField(source='variant.variant_name')
    inventory_item_name = serializers.ReadOnlyField(source='inventory_item.item_name')
    inventory_item_unit = serializers.ReadOnlyField(source='inventory_item.unit')
    inventory_item_cost = serializers.ReadOnlyField(source='inventory_item.unit_cost')

    class Meta:
        model = InventoryMapping
        fields = ['id', 'product', 'variant', 'inventory_item', 'consumption_rate',
                  'product_name', 'variant_name', 'inventory_item_name', 'inventory_item_unit', 'inventory_item_cost']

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

            mappings_raw = mutable_data.get('recipe_mappings')
            if isinstance(mappings_raw, str):
                try:
                    mutable_data['recipe_mappings'] = json.loads(mappings_raw)
                except Exception:
                    mutable_data['recipe_mappings'] = []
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
        mappings_data = self.initial_data.get('recipe_mappings', [])
        if isinstance(mappings_data, str):
            try:
                mappings_data = json.loads(mappings_data)
            except Exception:
                mappings_data = []

        product = Product.objects.create(**validated_data)

        # 1. Create Variants
        variant_name_to_obj = {}
        for v in variants_data:
            v.pop('id', None)
            v_obj = ProductVariant.objects.create(product=product, **v)
            variant_name_to_obj[v_obj.variant_name] = v_obj

        # 2. Create Recipe/BOM Mappings
        for m in mappings_data:
            inv_item_id = m.get('inventory_item') or m.get('inventory_item_id')
            rate = m.get('consumption_rate')
            if inv_item_id and rate:
                v_target = None
                v_name = m.get('variant_name')
                if v_name and v_name in variant_name_to_obj:
                    v_target = variant_name_to_obj[v_name]

                InventoryMapping.objects.create(
                    product=product,
                    variant=v_target,
                    inventory_item_id=inv_item_id,
                    consumption_rate=rate
                )

        return product

    @transaction.atomic
    def update(self, instance, validated_data):
        variants_data = validated_data.pop('variants', None)
        mappings_data = self.initial_data.get('recipe_mappings', None)
        if isinstance(mappings_data, str):
            try:
                mappings_data = json.loads(mappings_data)
            except Exception:
                mappings_data = None

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        # Update variants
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

        # Update recipe/BOM mappings if supplied
        if mappings_data is not None:
            instance.inventory_mappings.all().delete()
            all_variants = {v.id: v for v in instance.variants.all()}
            for m in mappings_data:
                inv_item_id = m.get('inventory_item') or m.get('inventory_item_id')
                rate = m.get('consumption_rate')
                if inv_item_id and rate:
                    v_id = m.get('variant') or m.get('variant_id')
                    v_target = all_variants.get(v_id) if v_id else None

                    InventoryMapping.objects.create(
                        product=instance,
                        variant=v_target,
                        inventory_item_id=inv_item_id,
                        consumption_rate=rate
                    )

        return instance
