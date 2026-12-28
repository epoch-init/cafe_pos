import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import AccountingDay, Product, Category, Sale, SaleItem, Kitchen, Table, TableOrder

User = get_user_model()

@pytest.fixture
def api_client():
    return APIClient()

@pytest.fixture
def setup_pos_data():
    admin_user = User.objects.create_superuser(username='admin', password='password')
    admin_user.role = 'admin'
    admin_user.pin = '1234'
    admin_user.save()

    waiter_bob = User.objects.create_user(username='waiter_bob', role='waitstaff')
    waiter_alice = User.objects.create_user(username='waiter_alice', role='waitstaff')
    cashier = User.objects.create_user(username='cashier_ian', role='cashier', pin='5555')
    manager = User.objects.create_user(username='manager_mary', role='manager', pin='7777')

    shift_1 = AccountingDay.objects.create(name='Morning Shift', active_status=False)
    shift_2 = AccountingDay.objects.create(name='Evening Shift', active_status=True)

    kitchen_bar = Kitchen.objects.create(name='Main Bar', printer_target='\\\\printer\\bar')
    kitchen_grill = Kitchen.objects.create(name='Grill Station', printer_target='\\\\printer\\grill')

    category = Category.objects.create(name="Beer")
    product_beer = Product.objects.create(
        name="Asmara Beer",
        category=category,
        kitchen=kitchen_bar,
        price=50.00,
        cost_price=30.00,
        stock_quantity=100.00,
        shots_per_unit=1.00
    )
    product_burger = Product.objects.create(
        name="Burger",
        category=category,
        kitchen=kitchen_grill,
        price=150.00,
        cost_price=80.00,
        stock_quantity=50.00
    )
    product_pizza = Product.objects.create(
        name="Pizza",
        category=category,
        kitchen=kitchen_grill,
        price=200.00,
        cost_price=100.00,
        stock_quantity=30.00
    )

    table_1 = Table.objects.create(name='1', status='free')

    return {
        'admin': admin_user,
        'waiter_bob': waiter_bob,
        'waiter_alice': waiter_alice,
        'cashier': cashier,
        'manager': manager,
        'shift_1': shift_1,
        'shift_2': shift_2,
        'kitchen_bar': kitchen_bar,
        'kitchen_grill': kitchen_grill,
        'product': product_beer,
        'burger': product_burger,
        'pizza': product_pizza,
        'table_1': table_1
    }

@pytest.mark.django_db
def test_successful_checkout(api_client, setup_pos_data):
    user = setup_pos_data['admin']
    product = setup_pos_data['product']
    
    api_client.force_authenticate(user=user)

    payload = {
        "items": [
            {
                "product_id": product.id,
                "variant_id": 0,
                "name": product.name,
                "receipt_name": product.name,
                "qty": "2.00",
                "price": "50.00"
            }
        ],
        "table_id": None,
        "payment_method": "cash"
    }

    response = api_client.post('/api/pos/checkout/', payload, format='json')
    assert response.status_code == 200
    assert response.data['status'] == 'success'

    sale = Sale.objects.get(id=response.data['sale_id'])
    assert sale.total == 100.00
    assert sale.total_cost == 60.00

    product.refresh_from_db()
    assert product.stock_quantity == 98.00

@pytest.mark.django_db
def test_multiple_rounds_on_table_share_single_order_id(api_client, setup_pos_data):
    """
    Verifies that multiple rounds ordered on the same occupied table reuse
    the exact same Order/Sale ID and tag each round with round_number.
    """
    bob = setup_pos_data['waiter_bob']
    beer = setup_pos_data['product']
    burger = setup_pos_data['burger']
    table = setup_pos_data['table_1']

    api_client.force_authenticate(user=bob)

    # 1. Round 1: Order 2x Beer on free table
    res_r1 = api_client.post('/api/pos/checkout/', {
        "items": [{"product_id": beer.id, "variant_id": 0, "name": beer.name, "receipt_name": beer.name, "qty": "2.00", "price": "50.00"}],
        "table_id": table.id,
        "payment_method": "cash"
    }, format='json')

    assert res_r1.status_code == 200
    order_id_1 = res_r1.data['order_id']
    assert res_r1.data['round_number'] == 1

    table.refresh_from_db()
    assert table.status == 'occupied'
    assert table.active_order_id == order_id_1
    assert table.running_total == Decimal('100.00')

    # 2. Check Next Order ID endpoint for Table 1
    res_next = api_client.get(f'/api/pos/next-order-id/?table_id={table.id}')
    assert res_next.status_code == 200
    assert res_next.data['next_order_id'] == order_id_1
    assert res_next.data['round_number'] == 2
    assert res_next.data['is_existing_order'] is True

    # 3. Round 2: Order 1x Burger on Table 1
    res_r2 = api_client.post('/api/pos/checkout/', {
        "items": [{"product_id": burger.id, "variant_id": 0, "name": burger.name, "receipt_name": burger.name, "qty": "1.00", "price": "150.00"}],
        "table_id": table.id,
        "payment_method": "cash"
    }, format='json')

    assert res_r2.status_code == 200
    # Crucial: Round 2 MUST have the EXACT SAME order_id as Round 1!
    assert res_r2.data['order_id'] == order_id_1
    assert res_r2.data['round_number'] == 2

    # Verify database has ONLY 1 Sale object for this table seating
    assert Sale.objects.filter(table=table).count() == 1
    sale = Sale.objects.get(id=order_id_1)
    assert sale.total == Decimal('250.00')

    # Verify items are partitioned across round_number
    r1_items = sale.items.filter(round_number=1)
    r2_items = sale.items.filter(round_number=2)
    assert r1_items.count() == 1
    assert r1_items.first().product == beer
    assert r2_items.count() == 1
    assert r2_items.first().product == burger

    # Verify table orders summary separates rounds under the same order
    res_summary = api_client.get(f'/api/tables/{table.id}/orders_summary/')
    assert res_summary.status_code == 200
    assert res_summary.data['order_id'] == order_id_1
    assert res_summary.data['rounds_count'] == 2
    assert res_summary.data['rounds'][0]['round_number'] == 1
    assert res_summary.data['rounds'][1]['round_number'] == 2

    # Settle table and verify receipt carries the single order number
    res_free = api_client.post(f'/api/tables/{table.id}/free_table/', {'print_receipt': False}, format='json')
    assert res_free.status_code == 200
    assert res_free.data['order_id'] == order_id_1
    assert res_free.data['final_total'] == 250.00

    table.refresh_from_db()
    assert table.status == 'free'
    assert table.active_order_id is None

@pytest.mark.django_db
def test_cashier_blocked_from_selling(api_client, setup_pos_data):
    cashier = setup_pos_data['cashier']
    beer = setup_pos_data['product']

    api_client.force_authenticate(user=cashier)
    payload = {
        "items": [{"product_id": beer.id, "variant_id": 0, "name": beer.name, "receipt_name": beer.name, "qty": "1.00", "price": "50.00"}],
        "table_id": None,
        "payment_method": "cash"
    }

    res = api_client.post('/api/pos/checkout/', payload, format='json')
    assert res.status_code == 403
    assert 'Cashiers are restricted from placing sales orders' in res.data['error']

@pytest.mark.django_db
def test_cashier_shift_summary_includes_employee_orders(api_client, setup_pos_data):
    bob = setup_pos_data['waiter_bob']
    cashier = setup_pos_data['cashier']
    shift = setup_pos_data['shift_2']
    beer = setup_pos_data['product']

    s_bob = Sale.objects.create(user=bob, accounting_day=shift, total=Decimal('100.00'), paid_amount=Decimal('100.00'), payment_method='cash', is_paid=True)
    SaleItem.objects.create(sale=s_bob, product=beer, product_name=beer.name, unit_price=Decimal('50.00'), qty=Decimal('2.00'), subtotal=Decimal('100.00'))

    api_client.force_authenticate(user=cashier)
    res = api_client.get(f'/api/pos/cashier-summary/?shift_id={shift.id}')
    assert res.status_code == 200
    data = res.data

    bob_record = next(e for e in data['employees'] if e['username'] == 'waiter_bob')
    assert bob_record['cash_total'] == 100.00
    assert 'orders' in bob_record
    assert len(bob_record['orders']) == 1
    assert bob_record['orders'][0]['id'] == s_bob.id
    assert bob_record['orders'][0]['items'][0]['name'] == 'Asmara Beer'

@pytest.mark.django_db
def test_waitstaff_blocked_from_voiding_orders(api_client, setup_pos_data):
    bob = setup_pos_data['waiter_bob']
    shift = setup_pos_data['shift_2']
    beer = setup_pos_data['product']

    sale = Sale.objects.create(
        user=bob,
        accounting_day=shift,
        total=Decimal('100.00'),
        paid_amount=Decimal('100.00'),
        is_paid=True
    )
    SaleItem.objects.create(
        sale=sale,
        product=beer,
        product_name=beer.name,
        unit_price=Decimal('50.00'),
        qty=Decimal('2.00'),
        subtotal=Decimal('100.00'),
        stock_deducted=Decimal('2.0000')
    )

    api_client.force_authenticate(user=bob)
    res = api_client.post('/api/pos/void/', {'sale_id': sale.id, 'reason': 'Test'}, format='json')
    assert res.status_code == 403

@pytest.mark.django_db
def test_manager_can_void_order_and_restore_stock(api_client, setup_pos_data):
    bob = setup_pos_data['waiter_bob']
    manager = setup_pos_data['manager']
    shift = setup_pos_data['shift_2']
    beer = setup_pos_data['product']

    sale = Sale.objects.create(
        user=bob,
        accounting_day=shift,
        total=Decimal('100.00'),
        paid_amount=Decimal('100.00'),
        is_paid=True
    )
    SaleItem.objects.create(
        sale=sale,
        product=beer,
        product_name=beer.name,
        unit_price=Decimal('50.00'),
        qty=Decimal('2.00'),
        subtotal=Decimal('100.00'),
        stock_deducted=Decimal('2.0000')
    )
    beer.stock_quantity -= 2.00
    beer.save()
    assert beer.stock_quantity == Decimal('98.00')

    api_client.force_authenticate(user=manager)
    res = api_client.post('/api/pos/void/', {
        'sale_id': sale.id,
        'reason': 'Customer Left / Cancelled'
    }, format='json')

    assert res.status_code == 200
    assert res.data['status'] == 'success'

    sale.refresh_from_db()
    assert sale.is_void is True
    assert sale.void_reason == 'Customer Left / Cancelled'
    assert sale.voided_by == manager

    beer.refresh_from_db()
    assert beer.stock_quantity == Decimal('100.00')
