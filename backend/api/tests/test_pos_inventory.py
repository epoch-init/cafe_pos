from django.utils import timezone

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

    waiter = User.objects.create_user(username='waiter_user', password='password123', pin='1234')
    waiter.role = 'waitstaff'
    waiter.save()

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
        'waiter': waiter,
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
        admin = test_setup['admin']
        product = test_setup['product']
        variant = test_setup['variant']
        shift = test_setup['shift']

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

        assert data['product']['stock_quantity'] == 10.0
        assert data['summary']['total_quantity_sold'] == 2.0
        assert data['summary']['total_revenue'] == 700.00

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
                {'variant_name': 'Pint', 'variant_name_ti': 'ፓይንት', 'variant_price': '60.00', 'shots_per_variant': '1.00'},
                {'variant_name': 'Half-Pint', 'variant_name_ti': None, 'variant_price': '35.00', 'shots_per_variant': '0.50'}
            ]
        }

        res = client.post('/api/products/', payload, format='json')
        assert res.status_code == 201
        product = Product.objects.get(id=res.data['id'])
        assert product.name_ti == 'ናይ በርሚል ቢራ'
        assert product.variants.count() == 2

    def test_checkout_with_variant_and_fractional_stock_deduction(self, client, test_setup):
        waiter = test_setup['waiter']
        product = test_setup['product']
        variant = test_setup['variant']

        client.force_authenticate(user=waiter)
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
            paid_amount=Decimal('300.00'),
            is_paid=True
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
