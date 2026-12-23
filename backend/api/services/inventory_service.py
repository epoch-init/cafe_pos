"""
Unified Inventory & Recipe (BOM) Deduction Engine.
Handles automatic deduction and restoration of raw inventory stock (bottles, meat, buns, oil, etc.)
whenever sales are checked out or voided.
Applies variant-level portion reduction ratios (shots_per_variant) to raw ingredient consumption.
"""

from decimal import Decimal
from django.db import transaction
from api.models import Product, ProductVariant, InventoryItem, InventoryMapping, SaleItem

def deduct_inventory_for_sale_item(product: Product, variant: ProductVariant, qty: Decimal) -> Decimal:
    """
    Deducts stock from raw inventory items based on configured recipes (InventoryMapping).
    If a portion variant is ordered, multiplies consumption rate by the variant's ratio (shots_per_variant):
    e.g. 0.5L portion with ratio 0.5 consumes: qty * 0.5 * ingredient_consumption_rate.
    If no recipe mappings exist, falls back to direct Product.stock_quantity deduction.
    """
    total_deducted = Decimal('0.0000')
    portion_ratio = variant.shots_per_variant if variant and variant.shots_per_variant > Decimal('0.00') else Decimal('1.00')

    # 1. Query configured recipe mappings for this variant or base product
    mappings = []
    if variant:
        mappings = list(InventoryMapping.objects.filter(variant=variant).select_related('inventory_item'))
    
    if not mappings:
        mappings = list(InventoryMapping.objects.filter(product=product, variant__isnull=True).select_related('inventory_item'))

    # 2. If recipes exist: deduct each mapped raw inventory item scaled by the portion ratio
    if mappings:
        for mapping in mappings:
            inv_item = InventoryItem.objects.select_for_update().get(id=mapping.inventory_item_id)
            # Apply variant portion ratio: if mapping is variant-specific, consumption_rate is already exact
            scale = Decimal('1.00') if mapping.variant_id else portion_ratio
            needed_amount = qty * mapping.consumption_rate * scale
            inv_item.stock_quantity -= needed_amount
            inv_item.save(update_fields=['stock_quantity'])
            total_deducted += needed_amount
        return total_deducted

    # 3. Fallback: Direct bottle/unit deduction on the Product model
    variant_shots = variant.shots_per_variant if variant else Decimal('0.00')
    shots_used = qty * variant_shots if variant_shots > Decimal('0.00') else qty * product.shots_per_unit
    deduct_qty = shots_used / product.shots_per_unit if product.shots_per_unit > Decimal('0.00') else shots_used
    
    product.stock_quantity -= deduct_qty
    product.save(update_fields=['stock_quantity'])
    return deduct_qty

def restore_inventory_for_sale_item(item: SaleItem):
    """
    Restores deducted inventory quantities back to raw stock when a sale or tab is voided.
    """
    qty = Decimal(str(item.qty))
    product = item.product
    variant = item.variant
    portion_ratio = variant.shots_per_variant if variant and variant.shots_per_variant > Decimal('0.00') else Decimal('1.00')

    if not product:
        return

    # 1. Check if recipe mappings exist
    mappings = []
    if variant:
        mappings = list(InventoryMapping.objects.filter(variant=variant).select_related('inventory_item'))
    if not mappings:
        mappings = list(InventoryMapping.objects.filter(product=product, variant__isnull=True).select_related('inventory_item'))

    if mappings:
        for mapping in mappings:
            inv_item = InventoryItem.objects.select_for_update().get(id=mapping.inventory_item_id)
            scale = Decimal('1.00') if mapping.variant_id else portion_ratio
            returned_amount = qty * mapping.consumption_rate * scale
            inv_item.stock_quantity += returned_amount
            inv_item.save(update_fields=['stock_quantity'])
        return

    # 2. Fallback: restore to Product.stock_quantity
    product_obj = Product.objects.select_for_update().get(id=product.id)
    product_obj.stock_quantity += Decimal(str(item.stock_deducted))
    product_obj.save(update_fields=['stock_quantity'])
