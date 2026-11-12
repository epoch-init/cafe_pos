import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Table, TableOrder, Sale, AccountingDay

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def table_setup():
    admin = User.objects.create_superuser(username='admin_staff', password='password123', pin='9999')
    admin.role = 'admin'
    admin.save()

    cashier = User.objects.create_user(username='cashier_staff', password='password123', pin='1234')
    cashier.role = 'cashier'
    cashier.save()

    shift = AccountingDay.objects.create(active_status=True)

    free_table = Table.objects.create(name='1', status='free', running_total=Decimal('0.00'))

    occupied_table = Table.objects.create(
        name='2',
        status='occupied',
        running_total=Decimal('250.00'),
        opener_user=cashier
    )

    sale = Sale.objects.create(
        user=cashier,
        accounting_day=shift,
        total=Decimal('250.00'),
        paid_amount=Decimal('250.00')
    )

    order = TableOrder.objects.create(
        table=occupied_table,
        user=cashier,
        sale=sale,
        is_open=True,
        total=Decimal('250.00')
    )
    occupied_table.active_order_id = order.id
    occupied_table.save()

    return {
        'admin': admin,
        'cashier': cashier,
        'free_table': free_table,
        'occupied_table': occupied_table,
        'order': order
    }

@pytest.mark.django_db
class TestTablesSuite:

    def test_list_tables(self, client, table_setup):
        """Cashiers and Admins can view all tables."""
        client.force_authenticate(user=table_setup['cashier'])
        res = client.get('/api/tables/')
        assert res.status_code == 200
        assert len(res.data) >= 2

    def test_close_table_fails_if_already_free(self, client, table_setup):
        """Cannot close a table that is already free."""
        client.force_authenticate(user=table_setup['cashier'])
        free_table = table_setup['free_table']
        res = client.post(f'/api/tables/{free_table.id}/close_table/')
        assert res.status_code == 400
        assert 'already free' in res.data['error']

    def test_close_table_fails_if_no_open_orders(self, client, table_setup):
        """Cannot close an occupied table if orders were already closed or corrupted."""
        client.force_authenticate(user=table_setup['cashier'])
        table = table_setup['occupied_table']
        # Mark order as closed beforehand
        table_setup['order'].is_open = False
        table_setup['order'].save()

        res = client.post(f'/api/tables/{table.id}/close_table/')
        assert res.status_code == 400
        assert 'No open orders' in res.data['error']

    def test_close_table_success(self, client, table_setup):
        """Closing a table marks orders closed, zeroes running total, and frees table."""
        client.force_authenticate(user=table_setup['cashier'])
        table = table_setup['occupied_table']
        order = table_setup['order']

        res = client.post(f'/api/tables/{table.id}/close_table/')
        assert res.status_code == 200
        assert res.data['status'] == 'success'

        # Verify Table reset
        table.refresh_from_db()
        assert table.status == 'free'
        assert table.running_total == Decimal('0.00')
        assert table.opener_user is None
        assert table.active_order_id is None

        # Verify TableOrder marked closed
        order.refresh_from_db()
        assert order.is_open is False
