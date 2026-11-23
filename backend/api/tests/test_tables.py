import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Table, TableOrder, Sale, AccountingDay, Product, Category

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

    shift = AccountingDay.objects.create(active_status=True)

    cat = Category.objects.create(name='Drinks')
    product = Product.objects.create(name='Soda', price=Decimal('25.00'), category=cat, stock_quantity=Decimal('50.00'))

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
        'product': product
    }

@pytest.mark.django_db
class TestTablesSuite:

    def test_list_tables_and_can_manage_flag(self, client, table_setup):
        """Waitstaff can view tables, with can_manage true only for free tables or their own."""
        client.force_authenticate(user=table_setup['waiter_bob'])
        res = client.get('/api/tables/')
        assert res.status_code == 200

        tables = {t['id']: t for t in res.data}
        assert tables[table_setup['free_table'].id]['can_manage'] is True
        assert tables[table_setup['occupied_table'].id]['can_manage'] is True
        assert tables[table_setup['occupied_table'].id]['opener_username'] == 'waiter_bob'

        # Another waiter views: can_manage is False for occupied table
        client.force_authenticate(user=table_setup['waiter_alice'])
        res_alice = client.get('/api/tables/')
        tables_alice = {t['id']: t for t in res_alice.data}
        assert tables_alice[table_setup['occupied_table'].id]['can_manage'] is False

    def test_unauthorized_waiter_cannot_add_order_to_others_table(self, client, table_setup):
        """Alice cannot add an order or round to Bob's occupied table."""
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
        """Bob can add items to his own occupied table."""
        client.force_authenticate(user=table_setup['waiter_bob'])
        payload = {
            'items': [{'product_id': table_setup['product'].id, 'name': 'Soda', 'receipt_name': 'Soda', 'qty': '1.00', 'price': '25.00'}],
            'table_id': table_setup['occupied_table'].id,
            'payment_method': 'cash'
        }
        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200
        assert res.data['status'] == 'success'

    def test_admin_can_add_order_to_any_table(self, client, table_setup):
        """Admin has manager override to add orders to any table."""
        client.force_authenticate(user=table_setup['admin'])
        payload = {
            'items': [{'product_id': table_setup['product'].id, 'name': 'Soda', 'receipt_name': 'Soda', 'qty': '1.00', 'price': '25.00'}],
            'table_id': table_setup['occupied_table'].id,
            'payment_method': 'cash'
        }
        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200

    def test_transfer_table_by_owner_success(self, client, table_setup):
        """Bob can transfer his table to Alice during a shift change."""
        client.force_authenticate(user=table_setup['waiter_bob'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/transfer_table/', {
            'target_user_id': table_setup['waiter_alice'].id
        }, format='json')

        assert res.status_code == 200
        assert res.data['status'] == 'success'
        assert res.data['new_opener'] == 'waiter_alice'

        occupied.refresh_from_db()
        assert occupied.opener_user == table_setup['waiter_alice']

        # Open orders are now reassigned
        order = table_setup['order']
        order.refresh_from_db()
        assert order.user == table_setup['waiter_alice']

    def test_unauthorized_waiter_cannot_transfer_others_table(self, client, table_setup):
        """Alice cannot hijack and transfer Bob's table."""
        client.force_authenticate(user=table_setup['waiter_alice'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/transfer_table/', {
            'target_user_id': table_setup['waiter_alice'].id
        }, format='json')

        assert res.status_code == 403
        assert 'Permission Denied' in res.data['error']

    def test_unauthorized_waiter_cannot_settle_others_table(self, client, table_setup):
        """Alice cannot settle or close Bob's table."""
        client.force_authenticate(user=table_setup['waiter_alice'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/settle_payment/', {
            'payment_method': 'cash',
            'paid_amount': '250.00'
        }, format='json')

        assert res.status_code == 403
        assert 'Permission Denied' in res.data['error']

    def test_cashier_and_admin_can_settle_any_table(self, client, table_setup):
        """Cashier can settle any table upon customer checkout."""
        client.force_authenticate(user=table_setup['cashier'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/settle_payment/', {
            'payment_method': 'cash',
            'paid_amount': '250.00'
        }, format='json')

        assert res.status_code == 200
        assert res.data['status'] == 'success'

        occupied.refresh_from_db()
        assert occupied.status == 'free'
        assert occupied.running_total == Decimal('0.00')
