from django.db import migrations

def standardize_saleitem_english_names(apps, schema_editor):
    SaleItem = apps.get_model('api', 'SaleItem')
    # Retroactively normalize all historical SaleItem rows to their canonical English names
    for item in SaleItem.objects.filter(product__isnull=False).select_related('product', 'variant'):
        if item.variant:
            canonical_name = f"{item.product.name} ({item.variant.variant_name})"
        else:
            canonical_name = item.product.name

        if item.product_name != canonical_name:
            item.product_name = canonical_name
            item.save(update_fields=['product_name'])

def reverse_noop(apps, schema_editor):
    pass

class Migration(migrations.Migration):

    dependencies = [
        ('api', '0020_stocktransaction'),
    ]

    operations = [
        migrations.RunPython(standardize_saleitem_english_names, reverse_noop),
    ]
