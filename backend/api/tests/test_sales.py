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
def test_cashier_blocked_from_selling(api_client, setup_pos_data):
    """Verifies that non-superuser cashiers are strictly blocked from placing checkout orders."""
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

    res_billiards = api_client.post('/api/pos/billiards/', {'mode': 'stecca', 'minutes': 30, 'amount': '50.00'}, format='json')
    assert res_billiards.status_code == 403

@pytest.mark.django_db
def test_cashier_shift_summary_view(api_client, setup_pos_data):
    bob = setup_pos_data['waiter_bob']
    alice = setup_pos_data['waiter_alice']
    cashier = setup_pos_data['cashier']
    shift = setup_pos_data['shift_2']
    beer = setup_pos_data['product']

    s_bob = Sale.objects.create(user=bob, accounting_day=shift, total=Decimal('100.00'), paid_amount=Decimal('100.00'), payment_method='cash', is_paid=True)
    SaleItem.objects.create(sale=s_bob, product=beer, product_name=beer.name, unit_price=Decimal('50.00'), qty=Decimal('2.00'), subtotal=Decimal('100.00'))

    s_alice = Sale.objects.create(user=alice, accounting_day=shift, total=Decimal('150.00'), paid_amount=Decimal('150.00'), payment_method='card', is_paid=True)
    SaleItem.objects.create(sale=s_alice, product=beer, product_name=beer.name, unit_price=Decimal('50.00'), qty=Decimal('3.00'), subtotal=Decimal('150.00'))

    api_client.force_authenticate(user=cashier)
    res = api_client.get(f'/api/pos/cashier-summary/?shift_id={shift.id}')
    assert res.status_code == 200
    data = res.data

    assert data['totals']['total_cash'] == 100.00
    assert data['totals']['total_card'] == 150.00
    assert data['totals']['grand_total'] == 250.00
    assert data['totals']['orders_count'] == 2

    assert len(data['employees']) == 2
    bob_record = next(e for e in data['employees'] if e['username'] == 'waiter_bob')
    alice_record = next(e for e in data['employees'] if e['username'] == 'waiter_alice')

    assert bob_record['cash_total'] == 100.00
    assert bob_record['card_total'] == 0.00

    assert alice_record['cash_total'] == 0.00
    assert alice_record['card_total'] == 150.00

@pytest.mark.django_db
def test_walkin_checkout_enters_queue_and_settles_manually(api_client, setup_pos_data):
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
    assert response.data['is_walkin_queue'] is True
    assert response.data['is_paid'] is False

    sale_id = response.data['sale_id']
    sale = Sale.objects.get(id=sale_id)
    assert sale.is_paid is False
    assert sale.total == Decimal('100.00')

    product.refresh_from_db()
    assert product.stock_quantity == Decimal('98.00')

    res_queue = api_client.get('/api/pos/walkin-queue/')
    assert res_queue.status_code == 200
    queue_ids = [q['id'] for q in res_queue.data]
    assert sale_id in queue_ids

    res_settle = api_client.post('/api/pos/settle-walkin/', {
        "sale_id": sale_id,
        "payment_method": "cash",
        "paid_amount": "100.00"
    }, format='json')

    assert res_settle.status_code == 200
    assert res_settle.data['status'] == 'success'
    assert res_settle.data['total'] == 100.00

    sale.refresh_from_db()
    assert sale.is_paid is True
    assert sale.paid_amount == Decimal('100.00')

    res_queue_after = api_client.get('/api/pos/walkin-queue/')
    assert sale_id not in [q['id'] for q in res_queue_after.data]

@pytest.mark.django_db
def test_void_order_direct_execution_and_stock_restoration(api_client, setup_pos_data):
    bob = setup_pos_data['waiter_bob']
    alice = setup_pos_data['waiter_alice']
    shift = setup_pos_data['shift_2']
    beer = setup_pos_data['product']

    assert beer.stock_quantity == Decimal('100.00')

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

    api_client.force_authenticate(user=alice)
    res_alice = api_client.post('/api/pos/void/', {'sale_id': sale.id, 'reason': 'Hack'}, format='json')
    assert res_alice.status_code == 403

    api_client.force_authenticate(user=bob)
    res_bob = api_client.post('/api/pos/void/', {
        'sale_id': sale.id,
        'reason': 'Customer Cancelled / Left'
    }, format='json')

    assert res_bob.status_code == 200
    assert res_bob.data['status'] == 'success'

    sale.refresh_from_db()
    assert sale.is_void is True
    assert sale.void_reason == 'Customer Cancelled / Left'

    beer.refresh_from_db()
    assert beer.stock_quantity == Decimal('100.00')

@pytest.mark.django_db
def test_void_tab_frees_table_and_restores_inventory(api_client, setup_pos_data):
    bob = setup_pos_data['waiter_bob']
    shift = setup_pos_data['shift_2']
    table = setup_pos_data['table_1']
    burger = setup_pos_data['burger']

    api_client.force_authenticate(user=bob)

    res_order = api_client.post('/api/pos/checkout/', {
        'items': [{'product_id': burger.id, 'variant_id': 0, 'name': burger.name, 'receipt_name': burger.name, 'qty': '1.00', 'price': '150.00'}],
        'table_id': table.id,
        'payment_method': 'cash'
    }, format='json')
    assert res_order.status_code == 200
    sale_id = res_order.data['sale_id']

    table.refresh_from_db()
    assert table.status == 'occupied'
    assert table.running_total == Decimal('150.00')

    burger.refresh_from_db()
    assert burger.stock_quantity == Decimal('49.00')

    res_void_tab = api_client.post(f'/api/tables/{table.id}/void_tab/', {
        'reason': 'Guest left without eating'
    }, format='json')

    assert res_void_tab.status_code == 200
    assert res_void_tab.data['status'] == 'success'

    table.refresh_from_db()
    assert table.status == 'free'
    assert table.running_total == Decimal('0.00')

    burger.refresh_from_db()
    assert burger.stock_quantity == Decimal('50.00')

    sale = Sale.objects.get(id=sale_id)
    assert sale.is_void is True
    assert sale.void_reason == 'Guest left without eating'

@pytest.mark.django_db
def test_multi_kitchen_checkout_creates_isolated_tickets(api_client, setup_pos_data):
    user = setup_pos_data['admin']
    beer = setup_pos_data['product']
    burger = setup_pos_data['burger']
    pizza = setup_pos_data['pizza']

    api_client.force_authenticate(user=user)

    payload = {
        "items": [
            {"product_id": beer.id, "variant_id": 0, "name": beer.name, "receipt_name": beer.name, "qty": "2.00", "price": "50.00"},
            {"product_id": burger.id, "variant_id": 0, "name": burger.name, "receipt_name": burger.name, "qty": "1.00", "price": "150.00"},
            {"product_id": pizza.id, "variant_id": 0, "name": pizza.name, "receipt_name": pizza.name, "qty": "1.00", "price": "200.00"}
        ],
        "table_id": None,
        "payment_method": "cash"
    }

    response = api_client.post('/api/pos/checkout/', payload, format='json')
    assert response.status_code == 200
    k_tickets = response.data['kitchen_tickets']
    assert len(k_tickets) == 2
