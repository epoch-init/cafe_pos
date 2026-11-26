import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import AccountingDay, Product, Category, Sale, SaleItem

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

    category = Category.objects.create(name="Beer")
    product_beer = Product.objects.create(
        name="Asmara Beer",
        category=category,
        price=50.00,
        cost_price=30.00,
        stock_quantity=100.00,
        shots_per_unit=1.00
    )
    product_burger = Product.objects.create(
        name="Burger",
        category=category,
        price=150.00,
        cost_price=80.00,
        stock_quantity=50.00
    )

    return {
        'admin': admin_user,
        'waiter_bob': waiter_bob,
        'waiter_alice': waiter_alice,
        'shift_1': shift_1,
        'shift_2': shift_2,
        'product': product_beer,
        'burger': product_burger
    }

@pytest.mark.django_db
def test_successful_checkout(api_client, setup_pos_data):
    """Test that a checkout successfully deducts stock and logs the sale."""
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
def test_checkout_fails_without_active_shift(api_client, setup_pos_data):
    """Test that checkout is blocked if no accounting day is open."""
    user = setup_pos_data['admin']
    AccountingDay.objects.all().update(active_status=False)

    api_client.force_authenticate(user=user)

    payload = {
        "items": [{"product_id": setup_pos_data['product'].id, "name": "Test", "receipt_name": "Test", "qty": 1, "price": 50}],
    }

    response = api_client.post('/api/pos/checkout/', payload, format='json')
    
    assert response.status_code == 400
    assert "No active accounting day" in response.data['error']

@pytest.mark.django_db
def test_checkout_receipt_ticket_payload_accuracy(api_client, setup_pos_data):
    """
    Verifies that checkout returns complete server ticket and line items
    so the client preview and vector PDF generator receive complete metadata.
    """
    user = setup_pos_data['admin']
    beer = setup_pos_data['product']
    burger = setup_pos_data['burger']
    api_client.force_authenticate(user=user)

    payload = {
        "items": [
            {"product_id": beer.id, "variant_id": 0, "name": beer.name, "receipt_name": beer.name, "qty": "2.00", "price": "50.00"},
            {"product_id": burger.id, "variant_id": 0, "name": burger.name, "receipt_name": burger.name, "qty": "1.00", "price": "150.00"}
        ],
        "table_id": None,
        "payment_method": "cash"
    }

    response = api_client.post('/api/pos/checkout/', payload, format='json')
    assert response.status_code == 200
    ticket = response.data['server_ticket']

    assert ticket['order_id'] == response.data['sale_id']
    assert ticket['destination'] == 'Walk-in'
    assert ticket['total'] == 250.00
    assert ticket['server'] == 'admin'
    assert len(ticket['items']) == 2

    ticket_item_names = [i['name'] for i in ticket['items']]
    assert 'Asmara Beer' in ticket_item_names
    assert 'Burger' in ticket_item_names

@pytest.mark.django_db
def test_my_shift_sales_isolation_per_waitstaff_and_shift(api_client, setup_pos_data):
    """
    Verifies that /api/pos/my-sales/ returns sales exclusively for the requesting user.
    """
    bob = setup_pos_data['waiter_bob']
    alice = setup_pos_data['waiter_alice']
    s1 = setup_pos_data['shift_1']
    s2 = setup_pos_data['shift_2']
    beer = setup_pos_data['product']
    burger = setup_pos_data['burger']

    sale_bob_s1 = Sale.objects.create(user=bob, accounting_day=s1, total=Decimal('100.00'), paid_amount=Decimal('100.00'), is_paid=True)
    SaleItem.objects.create(sale=sale_bob_s1, product=beer, product_name=beer.name, unit_price=Decimal('50.00'), qty=Decimal('2.00'), subtotal=Decimal('100.00'))

    sale_alice_s1 = Sale.objects.create(user=alice, accounting_day=s1, total=Decimal('150.00'), paid_amount=Decimal('150.00'), is_paid=True)
    SaleItem.objects.create(sale=sale_alice_s1, product=burger, product_name=burger.name, unit_price=Decimal('150.00'), qty=Decimal('1.00'), subtotal=Decimal('150.00'))

    sale_bob_s2 = Sale.objects.create(user=bob, accounting_day=s2, total=Decimal('150.00'), paid_amount=Decimal('150.00'), is_paid=True)
    SaleItem.objects.create(sale=sale_bob_s2, product=burger, product_name=burger.name, unit_price=Decimal('150.00'), qty=Decimal('1.00'), subtotal=Decimal('150.00'))

    api_client.force_authenticate(user=bob)
    res_s1 = api_client.get(f'/api/pos/my-sales/?shift_id={s1.id}')
    assert res_s1.status_code == 200
    data_s1 = res_s1.data

    assert data_s1['summary']['total_sales'] == 100.00
    assert data_s1['summary']['order_count'] == 1

    item_names = [i['name'] for i in data_s1['items_sold']]
    assert 'Asmara Beer' in item_names
    assert 'Burger' not in item_names

    res_s2 = api_client.get(f'/api/pos/my-sales/?shift_id={s2.id}')
    assert res_s2.status_code == 200
    data_s2 = res_s2.data

    assert data_s2['summary']['total_sales'] == 150.00
    assert data_s2['items_sold'][0]['name'] == 'Burger'

    api_client.force_authenticate(user=None)
    assert api_client.get('/api/pos/my-sales/').status_code == 401
