"""
Unified Inventory & Recipe (BOM) Deduction Engine.
Handles automatic deduction and restoration of raw inventory stock (bottles, meat, buns, oil, etc.)
whenever sales are checked out or voided.
"""

from decimal import Decimal
from django.db import transaction
from api.models import Product, ProductVariant, InventoryItem, InventoryMapping, SaleItem

def deduct_inventory_for_sale_item(product: Product, variant: ProductVariant, qty: Decimal) -> Decimal:
    """
    Deducts stock from raw inventory items based on configured recipes (InventoryMapping).
    If a variant is ordered, looks for variant-specific mappings first, then product-level mappings.
    If no inventory mappings exist, falls back to deducting Product.stock_quantity.
    Returns: the primary stock quantity deducted (for reporting and audit tracking).
    """
    total_deducted = Decimal('0.0000')

    # 1. Query configured recipe mappings for this product/variant
    mappings = []
    if variant:
        mappings = list(InventoryMapping.objects.filter(variant=variant).select_related('inventory_item'))
    
    if not mappings:
        mappings = list(InventoryMapping.objects.filter(product=product, variant__isnull=True).select_related('inventory_item'))

    # 2. If recipes exist: deduct each mapped raw inventory item atomically
    if mappings:
        for mapping in mappings:
            inv_item = InventoryItem.objects.select_for_update().get(id=mapping.inventory_item_id)
            needed_amount = qty * mapping.consumption_rate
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
            returned_amount = qty * mapping.consumption_rate
            inv_item.stock_quantity += returned_amount
            inv_item.save(update_fields=['stock_quantity'])
        return

    # 2. Fallback: restore to Product.stock_quantity
    product_obj = Product.objects.select_for_update().get(id=product.id)
    product_obj.stock_quantity += Decimal(str(item.stock_deducted))
    product_obj.save(update_fields=['stock_quantity'])
