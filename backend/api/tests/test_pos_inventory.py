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
    admin = User.objects.create_superuser(username='admin_user', password='password123', pin='9999')
    admin.role = 'admin'
    admin.save()

    cashier = User.objects.create_user(username='cashier_user', password='password123', pin='1234')
    cashier.role = 'cashier'
    cashier.save()

    shift = AccountingDay.objects.create(active_status=True)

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
        'admin': admin,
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

    # --- CATEGORIES ---
    def test_category_permissions(self, client, test_setup):
        """Cashiers can read categories, but only admins can create/update/delete."""
        cashier = test_setup['cashier']
        admin = test_setup['admin']

        # Cashier can list
        client.force_authenticate(user=cashier)
        res_list = client.get('/api/categories/')
        assert res_list.status_code == 200

        # Cashier cannot create
        res_create_denied = client.post('/api/categories/', {'name': 'Wine', 'sort_order': 2}, format='json')
        assert res_create_denied.status_code == 403

        # Admin can create
        client.force_authenticate(user=admin)
        res_create = client.post('/api/categories/', {'name': 'Wine', 'sort_order': 2}, format='json')
        assert res_create.status_code == 201
        assert Category.objects.filter(name='Wine').exists()

    # --- PRODUCTS & VARIANTS ---
    def test_product_and_variant_crud(self, client, test_setup):
        """Admin can create and update products and variants."""
        admin = test_setup['admin']
        client.force_authenticate(user=admin)

        # Create product
        prod_payload = {
            'name': 'Red Bull',
            'category': test_setup['category'].id,
            'price': '40.00',
            'cost_price': '25.00',
            'stock_quantity': '50.0000',
            'shots_per_unit': '1.00',
            'active': True
        }
        res_prod = client.post('/api/products/', prod_payload, format='json')
        assert res_prod.status_code == 201
        prod_id = res_prod.data['id']

        # Create variant for product
        var_payload = {
            'product': prod_id,
            'variant_name': 'Can',
            'variant_price': '40.00',
            'shots_per_variant': '1.00'
        }
        res_var = client.post('/api/product-variants/', var_payload, format='json')
        assert res_var.status_code == 201
        assert ProductVariant.objects.filter(product_id=prod_id, variant_name='Can').exists()

        # Cashier sees nested variants on product list
        client.force_authenticate(user=test_setup['cashier'])
        res_get = client.get(f'/api/products/{prod_id}/')
        assert res_get.status_code == 200
        assert len(res_get.data['variants']) == 1
        assert res_get.data['variants'][0]['variant_name'] == 'Can'

    # --- RAW INVENTORY & MAPPING ---
    def test_inventory_and_mapping(self, client, test_setup):
        """Admin manages raw inventory units and recipe consumption mappings."""
        admin = test_setup['admin']
        client.force_authenticate(user=admin)

        # Create Inventory Item
        inv_payload = {'item_name': 'Coffee Beans (1kg)', 'stock_quantity': '10.0000', 'unit_cost': '250.00'}
        res_inv = client.post('/api/inventory/', inv_payload, format='json')
        assert res_inv.status_code == 201

        # Read Mapping
        res_map = client.get('/api/inventory-mappings/')
        assert res_map.status_code == 200
        assert len(res_map.data) >= 1

    # --- BILLIARDS SERVICE SALES ---
    def test_billiards_checkout(self, client, test_setup):
        """Billiards creates a non-inventory sale tied to active accounting day."""
        client.force_authenticate(user=test_setup['cashier'])

        payload = {
            'mode': 'boccetta',
            'minutes': 45,
            'amount': '150.00'
        }
        res = client.post('/api/pos/billiards/', payload, format='json')
        assert res.status_code == 200
        sale_id = res.data['sale_id']

        sale = Sale.objects.get(id=sale_id)
        assert sale.total == Decimal('150.00')
        assert sale.total_cost == Decimal('0.00')
        
        item = sale.items.first()
        assert item.product is None
        assert 'Billiards - Boccetta (45 min)' in item.product_name

    def test_billiards_checkout_no_shift(self, client, test_setup):
        """Billiards fails if no shift is open."""
        test_setup['shift'].active_status = False
        test_setup['shift'].save()

        client.force_authenticate(user=test_setup['cashier'])
        payload = {'mode': 'stecca', 'minutes': 30, 'amount': '100.00'}
        res = client.post('/api/pos/billiards/', payload, format='json')
        assert res.status_code == 400

    # --- VOID SALE WITH EXACT STOCK RESTORATION ---
    def test_void_sale_restores_stock(self, client, test_setup):
        """Voiding a sale restores stock using the tracked stock_deducted field."""
        product = test_setup['product']
        admin = test_setup['admin']
        shift = test_setup['shift']

        # Initial stock: 10.0000
        assert product.stock_quantity == Decimal('10.0000')

        # Create a sale that deducted 1.5 units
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
        product.stock_quantity -= Decimal('1.5000') # Now 8.5
        product.save()

        # Non-admin cannot void
        client.force_authenticate(user=test_setup['cashier'])
        res_denied = client.post('/api/pos/void/', {'sale_id': sale.id}, format='json')
        assert res_denied.status_code == 403

        # Admin executes void
        client.force_authenticate(user=admin)
        res_void = client.post('/api/pos/void/', {'sale_id': sale.id}, format='json')
        assert res_void.status_code == 200

        # Verify sale state and stock restoration
        sale.refresh_from_db()
        assert sale.is_void is True

        product.refresh_from_db()
        assert product.stock_quantity == Decimal('10.0000')
