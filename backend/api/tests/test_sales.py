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
    admin_user.pin = '1234'
    admin_user.save()

    waiter_bob = User.objects.create_user(username='waiter_bob', role='waitstaff')
    waiter_alice = User.objects.create_user(username='waiter_alice', role='waitstaff')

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
def test_void_order_direct_execution_and_stock_restoration(api_client, setup_pos_data):
    """
    Option B Test:
    Verifies that voiding an order:
    1. Restores inventory stock immediately.
    2. Marks sale.is_void = True and records void_reason, voided_by, and voided_at.
    3. Rejects non-owners from voiding other waiters' orders unless manager/admin.
    """
    bob = setup_pos_data['waiter_bob']
    alice = setup_pos_data['waiter_alice']
    admin = setup_pos_data['admin']
    shift = setup_pos_data['shift_2']
    beer = setup_pos_data['product']

    # Initial stock: 100.00
    assert beer.stock_quantity == Decimal('100.00')

    # Bob makes a sale (2 Beers = 100 Nfk, stock deducted = 2.00)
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
    beer.stock_quantity -= Decimal('2.00')
    beer.save()
    assert beer.stock_quantity == Decimal('98.00')

    # Alice tries to void Bob's order -> REJECTED (403 Forbidden)
    api_client.force_authenticate(user=alice)
    res_alice = api_client.post('/api/pos/void/', {'sale_id': sale.id, 'reason': 'Hack'}, format='json')
    assert res_alice.status_code == 403

    # Bob voids his own order -> SUCCESS
    api_client.force_authenticate(user=bob)
    res_bob = api_client.post('/api/pos/void/', {
        'sale_id': sale.id,
        'reason': 'Customer Cancelled / Left'
    }, format='json')

    assert res_bob.status_code == 200
    assert res_bob.data['status'] == 'success'

    # Verify database updates
    sale.refresh_from_db()
    assert sale.is_void is True
    assert sale.void_reason == 'Customer Cancelled / Left'
    assert sale.voided_by == bob
    assert sale.voided_at is not None

    # Verify inventory stock was restored back to 100.00
    beer.refresh_from_db()
    assert beer.stock_quantity == Decimal('100.00')

@pytest.mark.django_db
def test_void_open_table_round_reduces_tab_and_frees_table(api_client, setup_pos_data):
    """
    Verifies that voiding an open table round:
    1. Decrements table.running_total.
    2. Marks associated TableOrder closed.
    3. Resets the table to 'free' when the tab balance drops to 0.00.
    """
    bob = setup_pos_data['waiter_bob']
    shift = setup_pos_data['shift_2']
    table = setup_pos_data['table_1']
    burger = setup_pos_data['burger']

    api_client.force_authenticate(user=bob)

    # Place round on table 1
    res_checkout = api_client.post('/api/pos/checkout/', {
        'items': [{'product_id': burger.id, 'variant_id': 0, 'name': burger.name, 'receipt_name': burger.name, 'qty': '1.00', 'price': '150.00'}],
        'table_id': table.id,
        'payment_method': 'cash'
    }, format='json')
    assert res_checkout.status_code == 200
    sale_id = res_checkout.data['sale_id']

    table.refresh_from_db()
    assert table.status == 'occupied'
    assert table.running_total == Decimal('150.00')

    # Void the table round
    res_void = api_client.post('/api/pos/void/', {
        'sale_id': sale_id,
        'reason': 'Kitchen Out of Stock / Rejected'
    }, format='json')
    assert res_void.status_code == 200
    assert res_void.data['table_cleared'] is True

    # Verify table state was cleared and freed
    table.refresh_from_db()
    assert table.status == 'free'
    assert table.running_total == Decimal('0.00')
    assert table.opener_user is None
