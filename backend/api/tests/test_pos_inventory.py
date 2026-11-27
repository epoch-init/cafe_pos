import pytest
import datetime
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from django.utils import timezone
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

    category = Category.objects.create(name='Beers', name_ti='ቢራታት', sort_order=1)
    
    product = Product.objects.create(
        name='Asmara Gin',
        name_ti='ኣስመራ ጂን',
        category=category,
        price=Decimal('700.00'),
        cost_price=Decimal('350.00'),
        stock_quantity=Decimal('10.0000'),
        low_stock_threshold=Decimal('2.00'),
        shots_per_unit=Decimal('26.00')
    )

    variant = ProductVariant.objects.create(
        product=product,
        variant_name='Half Bottle',
        variant_name_ti='ፍርቂ ጥርሙዝ',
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

    def test_product_sales_report_endpoint(self, client, test_setup):
        """
        Tests the product-specific sales report endpoint:
        - Accurately reports current inventory left.
        - Calculates total units sold and revenue within date range.
        - Breaks down portion/variant sales.
        - Lists recent orders.
        """
        admin = test_setup['admin']
        product = test_setup['product']
        variant = test_setup['variant']
        shift = test_setup['shift']

        # Create a sale in the current period
        sale = Sale.objects.create(
            user=admin,
            accounting_day=shift,
            total=Decimal('350.00'),
            paid_amount=Decimal('350.00'),
            created_at=timezone.now(),
            is_paid=True
        )
        SaleItem.objects.create(
            sale=sale,
            product=product,
            variant=variant,
            product_name=f"{product.name} ({variant.variant_name})",
            unit_price=Decimal('350.00'),
            qty=Decimal('2.00'),
            subtotal=Decimal('700.00'),
            stock_deducted=Decimal('1.0000')
        )

        client.force_authenticate(user=admin)
        res = client.get(f'/api/products/{product.id}/sales_report/')
        assert res.status_code == 200
        data = res.data

        # Verify Inventory Left
        assert data['product']['stock_quantity'] == 10.0
        assert data['summary']['current_stock'] == 10.0
        assert data['summary']['is_low_stock'] is False

        # Verify Sales aggregates
        assert data['summary']['total_quantity_sold'] == 2.0
        assert data['summary']['total_revenue'] == 700.00
        assert data['summary']['orders_count'] == 1

        # Verify Variant breakdown
        v_breakdown = data['variant_breakdown']
        assert len(v_breakdown) >= 1
        half_bottle = next(v for v in v_breakdown if v['variant_name'] == 'Half Bottle')
        assert half_bottle['quantity_sold'] == 2.0
        assert half_bottle['revenue'] == 700.00

        # Verify Recent Sales
        assert len(data['recent_sales']) == 1
        assert data['recent_sales'][0]['sale_id'] == sale.id

    def test_bilingual_product_and_variant_creation(self, client, test_setup):
        admin = test_setup['admin']
        category = test_setup['category']
        client.force_authenticate(user=admin)

        payload = {
            'name': 'Draft Beer',
            'name_ti': 'ናይ በርሚል ቢራ',
            'category': category.id,
            'price': '60.00',
            'cost_price': '30.00',
            'stock_quantity': '100.0000',
            'shots_per_unit': '1.00',
            'active': True,
            'variants': [
                {
                    'variant_name': 'Pint',
                    'variant_name_ti': 'ፓይንት',
                    'variant_price': '60.00',
                    'shots_per_variant': '1.00'
                },
                {
                    'variant_name': 'Half-Pint',
                    'variant_name_ti': None,
                    'variant_price': '35.00',
                    'shots_per_variant': '0.50'
                }
            ]
        }

        res = client.post('/api/products/', payload, format='json')
        assert res.status_code == 201
        prod_id = res.data['id']

        product = Product.objects.get(id=prod_id)
        assert product.name == 'Draft Beer'
        assert product.name_ti == 'ናይ በርሚል ቢራ'
        assert product.variants.count() == 2

    def test_product_creation_without_variants(self, client, test_setup):
        admin = test_setup['admin']
        category = test_setup['category']
        client.force_authenticate(user=admin)

        payload = {
            'name': 'Mineral Water',
            'name_ti': 'ማይ ሳባ',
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
        assert product.name_ti == 'ማይ ሳባ'
        assert float(product.price) == 20.00

    def test_product_update_bilingual_variants(self, client, test_setup):
        admin = test_setup['admin']
        product = test_setup['product']
        variant = test_setup['variant']
        client.force_authenticate(user=admin)

        update_payload = {
            'name': product.name,
            'name_ti': 'ኣስመራ ጂን ምሩጽ',
            'price': '700.00',
            'variants': [
                {
                    'id': variant.id,
                    'variant_name': 'Half Bottle',
                    'variant_name_ti': 'ፍርቂ ጥርሙዝ',
                    'variant_price': '380.00',
                    'shots_per_variant': '13.00'
                },
                {
                    'variant_name': 'Single Shot',
                    'variant_name_ti': 'ሓደ ሾት',
                    'variant_price': '35.00',
                    'shots_per_variant': '1.00'
                }
            ]
        }

        res = client.patch(f'/api/products/{product.id}/', update_payload, format='json')
        assert res.status_code == 200

        product.refresh_from_db()
        assert product.name_ti == 'ኣስመራ ጂን ምሩጽ'
        assert product.variants.count() == 2

    def test_checkout_with_variant_and_fractional_stock_deduction(self, client, test_setup):
        cashier = test_setup['cashier']
        product = test_setup['product']
        variant = test_setup['variant']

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

        product.refresh_from_db()
        assert product.stock_quantity == Decimal('9.5000')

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

        client.force_authenticate(user=admin)
        res_void = client.post('/api/pos/void/', {'sale_id': sale.id}, format='json')
        assert res_void.status_code == 200

        product.refresh_from_db()
        assert product.stock_quantity == Decimal('10.0000')
