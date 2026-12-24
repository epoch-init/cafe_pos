import re

def get_canonical_english_name(item) -> str:
    """
    Returns the English display name for a SaleItem.
    If product_name was saved in Tigrinya (contains Ge'ez script or matches product/variant name_ti),
    it reconstructs the canonical English name from product.name and variant.variant_name.
    Otherwise, preserves the existing English product_name.
    """
    p_name = getattr(item, 'product_name', None) or (item.product.name if getattr(item, 'product', None) else "Item")
    has_geez = bool(re.search(r'[\u1200-\u137F]', p_name))

    is_tigrinya = has_geez
    product = getattr(item, 'product', None)
    if not is_tigrinya and product and getattr(product, 'name_ti', None):
        if product.name_ti in p_name:
            is_tigrinya = True

    if is_tigrinya and product:
        variant = getattr(item, 'variant', None)
        if variant and getattr(variant, 'variant_name', None):
            return f"{product.name} ({variant.variant_name})"
        return product.name

    return p_name
