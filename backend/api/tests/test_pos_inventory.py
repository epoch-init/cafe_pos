from django.utils import timezone
import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import (
    Category, Product, ProductVariant, InventoryItem, 
    InventoryMapping, AccountingDay, Sale, SaleItem, StockTransaction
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

    category = Category.objects.create(name='Kitchen Food', sort_order=1)
    bar_cat = Category.objects.create(name='Bar Spirits', sort_order=2)
    draft_cat = Category.objects.create(name='Draft Beers', sort_order=3)
    
    burger_product = Product.objects.create(
        name='Classic Burger',
        category=category,
        price=Decimal('150.00'),
        cost_price=Decimal('65.00')
    )

    raw_meat = InventoryItem.objects.create(
        item_name='Minced Beef Meat',
        category='Meat',
        unit='kg',
        stock_quantity=Decimal('20.0000'),
        unit_cost=Decimal('320.00'),
        alert_threshold=Decimal('5.0000')
    )
    raw_bun = InventoryItem.objects.create(
        item_name='Burger Buns',
        category='Bakery',
        unit='pcs',
        stock_quantity=Decimal('50.0000'),
        unit_cost=Decimal('8.00'),
        alert_threshold=Decimal('10.0000')
    )

    InventoryMapping.objects.create(
        product=burger_product,
        inventory_item=raw_meat,
        consumption_rate=Decimal('0.1800')
    )
    InventoryMapping.objects.create(
        product=burger_product,
        inventory_item=raw_bun,
        consumption_rate=Decimal('1.0000')
    )

    gin_product = Product.objects.create(
        name='Asmara Gin',
        category=bar_cat,
        price=Decimal('700.00'),
        shots_per_unit=Decimal('26.00')
    )
    shot_variant = ProductVariant.objects.create(
        product=gin_product,
        variant_name='Single Shot',
        variant_price=Decimal('30.00'),
        shots_per_variant=Decimal('1.00')
    )
    full_bottle_variant = ProductVariant.objects.create(
        product=gin_product,
        variant_name='Full Bottle',
        variant_price=Decimal('700.00'),
        shots_per_variant=Decimal('26.00')
    )

    raw_gin_bottle = InventoryItem.objects.create(
        item_name='Asmara Gin 750ml Bottle',
        category='Spirits',
        unit='bottle',
        stock_quantity=Decimal('100.0000'),
        unit_cost=Decimal('350.00'),
        alert_threshold=Decimal('10.0000')
    )

    InventoryMapping.objects.create(
        product=gin_product,
        variant=shot_variant,
        inventory_item=raw_gin_bottle,
        consumption_rate=Decimal('0.0385')
    )
    InventoryMapping.objects.create(
        product=gin_product,
        variant=full_bottle_variant,
        inventory_item=raw_gin_bottle,
        consumption_rate=Decimal('1.0000')
    )

    # 3. Draft Beer with Portion Ratio: 0.5L portion with ratio 0.5
    draft_product = Product.objects.create(
        name='Asmara Draft Beer',
        category=draft_cat,
        price=Decimal('60.00')
    )
    half_liter_variant = ProductVariant.objects.create(
        product=draft_product,
        variant_name='0.5L Draft',
        variant_price=Decimal('35.00'),
        shots_per_variant=Decimal('0.5000')  # Ratio 0.5
    )
    raw_draft_keg = InventoryItem.objects.create(
        item_name='Draft Beer Keg 50L',
        category='Draft',
        unit='liter',
        stock_quantity=Decimal('50.0000'),
        unit_cost=Decimal('40.00'),
        alert_threshold=Decimal('5.0000')
    )
    InventoryMapping.objects.create(
        product=draft_product,
        inventory_item=raw_draft_keg,
        consumption_rate=Decimal('1.0000')  # Base rate: 1 liter scaled by variant ratio
    )

    return {
        'admin': super_admin,
        'waiter': waiter,
        'shift': shift,
        'burger_product': burger_product,
        'raw_meat': raw_meat,
        'raw_bun': raw_bun,
        'gin_product': gin_product,
        'shot_variant': shot_variant,
        'full_bottle_variant': full_bottle_variant,
        'raw_gin_bottle': raw_gin_bottle,
        'draft_product': draft_product,
        'half_liter_variant': half_liter_variant,
        'raw_draft_keg': raw_draft_keg
    }

@pytest.mark.django_db
class TestUnifiedInventorySuite:

    def test_portion_ratio_deducts_exact_fractional_units(self, client, test_setup):
        """
        Ordering 2x 0.5L Draft Beers (ratio 0.5) against a 1.0L consumption rate
        must deduct exactly 2 * 0.5 * 1.0 = 1.0 Liter from the 50L keg.
        """
        waiter = test_setup['waiter']
        draft = test_setup['draft_product']
        half_l = test_setup['half_liter_variant']
        keg = test_setup['raw_draft_keg']

        client.force_authenticate(user=waiter)
        payload = {
            'items': [
                {
                    'product_id': draft.id,
                    'variant_id': half_l.id,
                    'name': draft.name,
                    'receipt_name': f"{draft.name} ({half_l.variant_name})",
                    'qty': '2.00',
                    'price': '35.00'
                }
            ],
            'table_id': None,
            'payment_method': 'cash'
        }

        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200

        keg.refresh_from_db()
        # 50.0 - (2 * 0.5 * 1.0) = 49.0 Liters remaining
        assert keg.stock_quantity == Decimal('49.0000')

    def test_recipe_bom_deducts_raw_ingredients_on_sale(self, client, test_setup):
        waiter = test_setup['waiter']
        burger = test_setup['burger_product']
        raw_meat = test_setup['raw_meat']
        raw_bun = test_setup['raw_bun']

        client.force_authenticate(user=waiter)
        payload = {
            'items': [
                {
                    'product_id': burger.id,
                    'variant_id': 0,
                    'name': burger.name,
                    'receipt_name': burger.name,
                    'qty': '2.00',
                    'price': '150.00'
                }
            ],
            'table_id': None,
            'payment_method': 'cash'
        }

        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200

        raw_meat.refresh_from_db()
        raw_bun.refresh_from_db()

        assert raw_meat.stock_quantity == Decimal('19.6400')
        assert raw_bun.stock_quantity == Decimal('48.0000')

    def test_variant_portion_deducts_fractional_bottle_from_raw_inventory(self, client, test_setup):
        waiter = test_setup['waiter']
        gin = test_setup['gin_product']
        shot = test_setup['shot_variant']
        raw_bottle = test_setup['raw_gin_bottle']

        client.force_authenticate(user=waiter)
        payload = {
            'items': [
                {
                    'product_id': gin.id,
                    'variant_id': shot.id,
                    'name': gin.name,
                    'receipt_name': f"{gin.name} ({shot.variant_name})",
                    'qty': '2.00',
                    'price': '30.00'
                }
            ],
            'table_id': None,
            'payment_method': 'cash'
        }

        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200

        raw_bottle.refresh_from_db()
        expected_remaining = Decimal('100.0000') - (Decimal('2.00') * Decimal('0.0385'))
        assert raw_bottle.stock_quantity == expected_remaining

    def test_voiding_sale_restores_raw_inventory_items(self, client, test_setup):
        admin = test_setup['admin']
        burger = test_setup['burger_product']
        raw_meat = test_setup['raw_meat']
        raw_bun = test_setup['raw_bun']

        init_meat = raw_meat.stock_quantity
        init_bun = raw_bun.stock_quantity

        client.force_authenticate(user=admin)

        res_checkout = client.post('/api/pos/checkout/', {
            'items': [{'product_id': burger.id, 'variant_id': 0, 'name': burger.name, 'receipt_name': burger.name, 'qty': '3.00', 'price': '150.00'}],
            'table_id': None,
            'payment_method': 'cash'
        }, format='json')

        sale_id = res_checkout.data['sale_id']

        raw_meat.refresh_from_db()
        raw_bun.refresh_from_db()
        assert raw_meat.stock_quantity == init_meat - (Decimal('3.00') * Decimal('0.1800'))
        assert raw_bun.stock_quantity == init_bun - Decimal('3.0000')

        res_void = client.post('/api/pos/void/', {'sale_id': sale_id, 'reason': 'Order Cancelled'}, format='json')
        assert res_void.status_code == 200

        raw_meat.refresh_from_db()
        raw_bun.refresh_from_db()

        assert raw_meat.stock_quantity == init_meat
        assert raw_bun.stock_quantity == init_bun

    def test_receive_stock_computes_moving_weighted_average_cost_avco(self, client, test_setup):
        admin = test_setup['admin']
        client.force_authenticate(user=admin)

        beer_item = InventoryItem.objects.create(
            item_name='Draft Beer Keg',
            unit='bottle',
            stock_quantity=Decimal('10.0000'),
            unit_cost=Decimal('20.00')
        )

        res = client.post(f'/api/inventory/{beer_item.id}/receive_stock/', {
            'quantity': '10.0000',
            'purchase_price': '30.00',
            'note': 'Second batch bought at higher price'
        }, format='json')

        assert res.status_code == 200
        data = res.data

        beer_item.refresh_from_db()
        assert beer_item.stock_quantity == Decimal('20.0000')
        assert beer_item.unit_cost == Decimal('25.00')
        assert data['total_value'] == 500.00

        tx = StockTransaction.objects.get(id=data['transaction_id'])
        assert tx.transaction_type == 'purchase'
        assert tx.quantity_change == Decimal('10.0000')
        assert tx.unit_price == Decimal('30.00')
        assert tx.stock_after == Decimal('20.0000')

    def test_stock_adjustment_creates_auditable_transaction(self, client, test_setup):
        admin = test_setup['admin']
        client.force_authenticate(user=admin)
        meat = test_setup['raw_meat']

        res_spill = client.post(f'/api/inventory/{meat.id}/adjust_stock/', {
            'type': 'spillage',
            'quantity_change': '1.5000',
            'reason': 'Dropped on kitchen floor during prep'
        }, format='json')

        assert res_spill.status_code == 200
        meat.refresh_from_db()
        assert meat.stock_quantity == Decimal('18.5000')

        tx_spill = StockTransaction.objects.get(id=res_spill.data['transaction_id'])
        assert tx_spill.transaction_type == 'spillage'
        assert tx_spill.quantity_change == Decimal('-1.5000')
        assert tx_spill.reason == 'Dropped on kitchen floor during prep'

        res_history = client.get(f'/api/inventory/{meat.id}/transactions/')
        assert res_history.status_code == 200
        assert len(res_history.data) == 1
        assert res_history.data[0]['transaction_type'] == 'spillage'
