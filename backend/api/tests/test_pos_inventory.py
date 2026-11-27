import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import (
    Category, Product, ProductVariant, InventoryItem, 
    InventoryMapping, AccountingDay, Sale, SaleItem
)

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def test_setup():
    super_admin = User.objects.create_superuser(username='super_boss', password='password123', pin='9999')
    super_admin.role = 'superadmin'
    super_admin.save()

    cashier = User.objects.create_user(username='cashier_user', password='password123', pin='1234')
    cashier.role = 'cashier'
    cashier.save()

    shift = AccountingDay.objects.create(name='Active Shift', active_status=True)

    category = Category.objects.create(name='Beers', sort_order=1)
    
    product = Product.objects.create(
        name='Asmara Gin',
        category=category,
        price=Decimal('700.00'),
        cost_price=Decimal('350.00'),
        stock_quantity=Decimal('10.0000'),
        shots_per_unit=Decimal('26.00')
    )

    variant = ProductVariant.objects.create(
        product=product,
        variant_name='Half Bottle',
        variant_price=Decimal('350.00'),
        shots_per_variant=Decimal('13.00')
    )

    inv_item = InventoryItem.objects.create(
        item_name='Gin Raw Bottle',
        category='Liquor',
        stock_quantity=Decimal('50.0000'),
        unit_cost=Decimal('300.00')
    )

    mapping = InventoryMapping.objects.create(
        product=product,
        inventory_item=inv_item,
        consumption_rate=Decimal('1.0000')
    )

    return {
        'admin': super_admin,
        'cashier': cashier,
        'shift': shift,
        'category': category,
        'product': product,
        'variant': variant,
        'inv_item': inv_item,
        'mapping': mapping
    }

@pytest.mark.django_db
class TestPOSAndInventorySuite:

    # --- PRODUCT CREATION & NESTED VARIANTS ---
    def test_product_creation_with_nested_variants(self, client, test_setup):
        """Super-admin can create a product with multiple serving portion variants in a single call."""
        admin = test_setup['admin']
        category = test_setup['category']
        client.force_authenticate(user=admin)

        payload = {
            'name': 'Draft Beer',
            'category': category.id,
            'price': '60.00',
            'cost_price': '30.00',
            'stock_quantity': '100.0000',
            'shots_per_unit': '1.00',
            'active': True,
            'variants': [
                {'variant_name': 'Pint', 'variant_price': '60.00', 'shots_per_variant': '1.00'},
                {'variant_name': 'Half-Pint', 'variant_price': '35.00', 'shots_per_variant': '0.50'}
            ]
        }

        res = client.post('/api/products/', payload, format='json')
        assert res.status_code == 201
        prod_id = res.data['id']

        product = Product.objects.get(id=prod_id)
        assert product.variants.count() == 2

        var_names = [v.variant_name for v in product.variants.all()]
        assert 'Pint' in var_names
        assert 'Half-Pint' in var_names

    def test_product_creation_without_variants(self, client, test_setup):
        """A product created without variants acts as its own base item with an empty variants list."""
        admin = test_setup['admin']
        category = test_setup['category']
        client.force_authenticate(user=admin)

        payload = {
            'name': 'Mineral Water',
            'category': category.id,
            'price': '20.00',
            'cost_price': '10.00',
            'stock_quantity': '50.0000',
            'shots_per_unit': '1.00',
            'active': True,
            'variants': []
        }

        res = client.post('/api/products/', payload, format='json')
        assert res.status_code == 201
        product = Product.objects.get(id=res.data['id'])
        assert product.variants.count() == 0
        assert float(product.price) == 20.00

    def test_product_update_variants_sync(self, client, test_setup):
        """Updating a product modifies existing variants, adds new ones, and deletes removed ones."""
        admin = test_setup['admin']
        product = test_setup['product']
        variant = test_setup['variant']
        client.force_authenticate(user=admin)

        # Update: Modify Half Bottle price, remove nothing, add Single Shot
        update_payload = {
            'name': product.name,
            'price': '700.00',
            'variants': [
                {'id': variant.id, 'variant_name': 'Half Bottle', 'variant_price': '380.00', 'shots_per_variant': '13.00'},
                {'variant_name': 'Single Shot', 'variant_price': '35.00', 'shots_per_variant': '1.00'}
            ]
        }

        res = client.patch(f'/api/products/{product.id}/', update_payload, format='json')
        assert res.status_code == 200

        variant.refresh_from_db()
        assert variant.variant_price == Decimal('380.00')
        assert product.variants.count() == 2

        # Update again: Omit Half Bottle (delete it), retain Single Shot
        single_shot = product.variants.get(variant_name='Single Shot')
        res_del_var = client.patch(f'/api/products/{product.id}/', {
            'variants': [
                {'id': single_shot.id, 'variant_name': 'Single Shot', 'variant_price': '35.00', 'shots_per_variant': '1.00'}
            ]
        }, format='json')
        assert res_del_var.status_code == 200

        assert not ProductVariant.objects.filter(id=variant.id).exists()
        assert product.variants.count() == 1

    # --- CHECKOUT INVENTORY DEDUCTION WITH VARIANTS ---
    def test_checkout_with_variant_and_fractional_stock_deduction(self, client, test_setup):
        """Checking out a portion variant deducts inventory proportional to shots_per_variant."""
        cashier = test_setup['cashier']
        product = test_setup['product']
        variant = test_setup['variant']

        # Initial stock: 10.0000 bottles (26 shots per bottle).
        # Variant: Half Bottle uses 13 shots (0.5 bottle).
        client.force_authenticate(user=cashier)

        payload = {
            'items': [
                {
                    'product_id': product.id,
                    'variant_id': variant.id,
                    'name': product.name,
                    'receipt_name': f"{product.name} ({variant.variant_name})",
                    'qty': '1.00',
                    'price': '350.00'
                }
            ],
            'table_id': None,
            'payment_method': 'cash'
        }

        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200

        # Verify exact 0.5 bottle deduction (10.0000 -> 9.5000)
        product.refresh_from_db()
        assert product.stock_quantity == Decimal('9.5000')

        # Verify sale item recorded variant link and stock deduction
        sale_id = res.data['sale_id']
        sale_item = SaleItem.objects.get(sale_id=sale_id)
        assert sale_item.variant_id == variant.id
        assert sale_item.stock_deducted == Decimal('0.5000')
        assert sale_item.subtotal == Decimal('350.00')

    def test_checkout_without_variant_deducts_base_unit(self, client, test_setup):
        """Checking out a base product without variants deducts inventory proportional to shots_per_unit."""
        cashier = test_setup['cashier']
        cat = test_setup['category']

        prod_water = Product.objects.create(
            name='Water Bottle',
            category=cat,
            price=Decimal('20.00'),
            cost_price=Decimal('10.00'),
            stock_quantity=Decimal('20.0000'),
            shots_per_unit=Decimal('1.00')
        )

        client.force_authenticate(user=cashier)
        payload = {
            'items': [
                {
                    'product_id': prod_water.id,
                    'variant_id': 0,
                    'name': prod_water.name,
                    'receipt_name': prod_water.name,
                    'qty': '2.00',
                    'price': '20.00'
                }
            ],
            'table_id': None,
            'payment_method': 'cash'
        }

        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200

        prod_water.refresh_from_db()
        assert prod_water.stock_quantity == Decimal('18.0000')

    # --- RAW INVENTORY & VOIDS ---
    def test_inventory_and_mapping(self, client, test_setup):
        admin = test_setup['admin']
        client.force_authenticate(user=admin)

        inv_payload = {'item_name': 'Coffee Beans (1kg)', 'stock_quantity': '10.0000', 'unit_cost': '250.00'}
        res_inv = client.post('/api/inventory/', inv_payload, format='json')
        assert res_inv.status_code == 201

        res_map = client.get('/api/inventory-mappings/')
        assert res_map.status_code == 200
        assert len(res_map.data) >= 1

    def test_void_sale_restores_stock(self, client, test_setup):
        product = test_setup['product']
        admin = test_setup['admin']
        shift = test_setup['shift']

        sale = Sale.objects.create(
            user=admin,
            accounting_day=shift,
            total=Decimal('300.00'),
            total_cost=Decimal('150.00'),
            paid_amount=Decimal('300.00')
        )
        SaleItem.objects.create(
            sale=sale,
            product=product,
            product_name=product.name,
            unit_price=Decimal('100.00'),
            qty=Decimal('3.00'),
            subtotal=Decimal('300.00'),
            stock_deducted=Decimal('1.5000')
        )
        product.stock_quantity -= Decimal('1.5000')
        product.save()

        client.force_authenticate(user=test_setup['cashier'])
        res_denied = client.post('/api/pos/void/', {'sale_id': sale.id}, format='json')
        assert res_denied.status_code == 403

        client.force_authenticate(user=admin)
        res_void = client.post('/api/pos/void/', {'sale_id': sale.id}, format='json')
        assert res_void.status_code == 200

        sale.refresh_from_db()
        assert sale.is_void is True

        product.refresh_from_db()
        assert product.stock_quantity == Decimal('10.0000')
