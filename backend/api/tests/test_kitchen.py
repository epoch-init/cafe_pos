import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Kitchen, Product, Category, Table, AccountingDay, Sale

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def kitchen_setup():
    admin = User.objects.create_superuser(username='super_mgr', password='password123', pin='9999')
    admin.role = 'admin'
    admin.save()

    waitstaff = User.objects.create_user(username='waitstaff_sam', role='waitstaff', pin='1234')

    shift = AccountingDay.objects.create(active_status=True)

    bar = Kitchen.objects.create(name='Beverage Bar', printer_target='\\\\localhost\\Bar')
    grill = Kitchen.objects.create(name='Main Kitchen', printer_target='\\\\localhost\\Kitchen')

    cat = Category.objects.create(name='Menu')

    p_beer = Product.objects.create(name='Craft Beer', price=Decimal('60.00'), category=cat, kitchen=bar, stock_quantity=Decimal('20.00'))
    p_burger = Product.objects.create(name='Burger', price=Decimal('150.00'), category=cat, kitchen=grill, stock_quantity=Decimal('10.00'))

    table = Table.objects.create(name='5', status='free')

    return {
        'admin': admin,
        'waitstaff': waitstaff,
        'shift': shift,
        'bar': bar,
        'grill': grill,
        'p_beer': p_beer,
        'p_burger': p_burger,
        'table': table
    }

@pytest.mark.django_db
class TestKitchenAndRoutingSuite:

    def test_kitchen_permissions(self, client, kitchen_setup):
        client.force_authenticate(user=kitchen_setup['waitstaff'])
        assert client.get('/api/kitchens/').status_code == 200
        assert client.post('/api/kitchens/', {'name': 'Bakery'}, format='json').status_code == 403

        client.force_authenticate(user=kitchen_setup['admin'])
        res = client.post('/api/kitchens/', {'name': 'Bakery', 'printer_target': '192.168.1.50'}, format='json')
        assert res.status_code == 201
        assert Kitchen.objects.filter(name='Bakery').exists()

    def test_table_round_dispatches_kitchen_tickets_and_deducts_stock(self, client, kitchen_setup):
        waitstaff = kitchen_setup['waitstaff']
        table = kitchen_setup['table']
        p_beer = kitchen_setup['p_beer']
        p_burger = kitchen_setup['p_burger']

        client.force_authenticate(user=waitstaff)

        payload = {
            'items': [
                {'product_id': p_beer.id, 'name': p_beer.name, 'receipt_name': p_beer.name, 'qty': '2.00', 'price': '60.00'},
                {'product_id': p_burger.id, 'name': p_burger.name, 'receipt_name': p_burger.name, 'qty': '1.00', 'price': '150.00'}
            ],
            'table_id': table.id,
            'payment_method': 'cash'
        }

        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200
        data = res.data

        assert data['is_paid'] is False

        p_beer.refresh_from_db()
        p_burger.refresh_from_db()
        assert p_beer.stock_quantity == Decimal('18.00')
        assert p_burger.stock_quantity == Decimal('9.00')

        table.refresh_from_db()
        assert table.status == 'occupied'
        assert table.running_total == Decimal('270.00')

        assert data['server_ticket']['total'] == 270.0
        assert len(data['server_ticket']['items']) == 2

        k_tickets = data['kitchen_tickets']
        assert len(k_tickets) == 2
        station_names = [k['kitchen_name'] for k in k_tickets]
        assert 'Beverage Bar' in station_names
        assert 'Main Kitchen' in station_names

    def test_table_settle_payment(self, client, kitchen_setup):
        waitstaff = kitchen_setup['waitstaff']
        table = kitchen_setup['table']
        p_beer = kitchen_setup['p_beer']

        client.force_authenticate(user=waitstaff)

        client.post('/api/pos/checkout/', {
            'items': [{'product_id': p_beer.id, 'name': p_beer.name, 'receipt_name': p_beer.name, 'qty': '1.00', 'price': '60.00'}],
            'table_id': table.id,
            'payment_method': 'cash'
        }, format='json')

        res_settle = client.post(f'/api/tables/{table.id}/settle_payment/', {
            'payment_method': 'card',
            'paid_amount': '60.00'
        }, format='json')
        assert res_settle.status_code == 200
        assert res_settle.data['status'] == 'success'

        table.refresh_from_db()
        assert table.status == 'free'
        assert table.running_total == Decimal('0.00')

        sale = Sale.objects.filter(table=table).last()
        assert sale.is_paid is True
        assert sale.payment_method == 'card'
