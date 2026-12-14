import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Table, TableOrder, Sale, SaleItem, AccountingDay, Product, Category

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def table_setup():
    admin = User.objects.create_superuser(username='admin_staff', password='password123', pin='9999')
    admin.role = 'admin'
    admin.save()

    waiter_bob = User.objects.create_user(username='waiter_bob', password='password123', pin='1234')
    waiter_bob.role = 'waitstaff'
    waiter_bob.save()

    waiter_alice = User.objects.create_user(username='waiter_alice', password='password123', pin='5678')
    waiter_alice.role = 'waitstaff'
    waiter_alice.save()

    cashier = User.objects.create_user(username='cashier_charlie', password='password123', pin='4321')
    cashier.role = 'cashier'
    cashier.save()

    shift = AccountingDay.objects.create(name='Active Shift', active_status=True)

    cat = Category.objects.create(name='Drinks')
    product = Product.objects.create(name='Soda', price=Decimal('25.00'), category=cat, stock_quantity=Decimal('50.00'))
    burger = Product.objects.create(name='Burger', price=Decimal('100.00'), category=cat, stock_quantity=Decimal('20.00'))

    free_table = Table.objects.create(name='1', status='free', running_total=Decimal('0.00'))

    occupied_table = Table.objects.create(
        name='2',
        status='occupied',
        running_total=Decimal('250.00'),
        opener_user=waiter_bob
    )

    sale = Sale.objects.create(
        user=waiter_bob,
        accounting_day=shift,
        total=Decimal('250.00'),
        paid_amount=Decimal('0.00'),
        is_paid=False,
        table=occupied_table
    )

    # Add items to the table sale
    SaleItem.objects.create(sale=sale, product=product, product_name='Soda', unit_price=Decimal('25.00'), qty=Decimal('2.00'), subtotal=Decimal('50.00'))
    SaleItem.objects.create(sale=sale, product=burger, product_name='Burger', unit_price=Decimal('100.00'), qty=Decimal('2.00'), subtotal=Decimal('200.00'))

    order = TableOrder.objects.create(
        table=occupied_table,
        user=waiter_bob,
        sale=sale,
        is_open=True,
        total=Decimal('250.00')
    )
    occupied_table.active_order_id = order.id
    occupied_table.save()

    return {
        'admin': admin,
        'waiter_bob': waiter_bob,
        'waiter_alice': waiter_alice,
        'cashier': cashier,
        'free_table': free_table,
        'occupied_table': occupied_table,
        'order': order,
        'product': product,
        'burger': burger
    }

@pytest.mark.django_db
class TestTablesSuite:

    def test_list_tables_and_can_manage_flag(self, client, table_setup):
        client.force_authenticate(user=table_setup['waiter_bob'])
        res = client.get('/api/tables/')
        assert res.status_code == 200

        tables = {t['id']: t for t in res.data}
        assert tables[table_setup['free_table'].id]['can_manage'] is True
        assert tables[table_setup['occupied_table'].id]['can_manage'] is True
        assert tables[table_setup['occupied_table'].id]['opener_username'] == 'waiter_bob'

        client.force_authenticate(user=table_setup['waiter_alice'])
        res_alice = client.get('/api/tables/')
        tables_alice = {t['id']: t for t in res_alice.data}
        assert tables_alice[table_setup['occupied_table'].id]['can_manage'] is False

    def test_unauthorized_waiter_cannot_add_order_to_others_table(self, client, table_setup):
        client.force_authenticate(user=table_setup['waiter_alice'])
        payload = {
            'items': [{'product_id': table_setup['product'].id, 'name': 'Soda', 'receipt_name': 'Soda', 'qty': '1.00', 'price': '25.00'}],
            'table_id': table_setup['occupied_table'].id,
            'payment_method': 'cash'
        }
        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 403
        assert 'Permission Denied' in res.data['error']
        assert 'waiter_bob' in res.data['error']

    def test_authorized_opener_can_add_order_to_own_table(self, client, table_setup):
        client.force_authenticate(user=table_setup['waiter_bob'])
        payload = {
            'items': [{'product_id': table_setup['product'].id, 'name': 'Soda', 'receipt_name': 'Soda', 'qty': '1.00', 'price': '25.00'}],
            'table_id': table_setup['occupied_table'].id,
            'payment_method': 'cash'
        }
        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200
        assert res.data['status'] == 'success'

    def test_settle_payment_returns_itemized_receipt_data(self, client, table_setup):
        """Verifies that settling a table returns the complete list of items consumed for the final receipt."""
        client.force_authenticate(user=table_setup['cashier'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/settle_payment/', {
            'payment_method': 'cash',
            'paid_amount': '250.00'
        }, format='json')

        assert res.status_code == 200
        data = res.data

        assert data['status'] == 'success'
        assert data['final_total'] == 250.00
        assert 'items' in data
        assert len(data['items']) == 2

        item_names = [i['name'] for i in data['items']]
        assert 'Soda' in item_names
        assert 'Burger' in item_names

        soda_item = next(i for i in data['items'] if i['name'] == 'Soda')
        assert soda_item['qty'] == 2.0
        assert soda_item['subtotal'] == 50.0

        # Subtotal + tax calculation
        assert data['subtotal'] > 0
        assert data['tax'] > 0
        assert round(data['subtotal'] + data['tax'], 2) == 250.00
