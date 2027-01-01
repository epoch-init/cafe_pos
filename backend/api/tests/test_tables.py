import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Table, TableOrder, Sale, SaleItem, AccountingDay, Product, Category, Setting

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def table_setup():
    Setting.objects.all().delete()
    Setting.objects.create(venue_name='Zemen Lounge', printer_target='', auto_settle_orders=True, manual_table_assignment=False)

    superadmin = User.objects.create_superuser(username='super_admin', password='password123', pin='9999')
    superadmin.role = 'superadmin'
    superadmin.save()

    admin_user = User.objects.create_user(username='admin_viewer', password='password123', pin='8888')
    admin_user.role = 'admin'
    admin_user.save()

    waiter_bob = User.objects.create_user(username='waiter_bob', password='password123', pin='1234')
    waiter_bob.role = 'waitstaff'
    waiter_bob.save()

    waiter_alice = User.objects.create_user(username='waiter_alice', password='password123', pin='1234')
    waiter_alice.role = 'waitstaff'
    waiter_alice.save()

    manager = User.objects.create_user(username='manager_mary', password='password123', pin='7777')
    manager.role = 'manager'
    manager.save()

    shift_1 = AccountingDay.objects.create(name='Morning Shift', active_status=False)
    shift_2 = AccountingDay.objects.create(name='Evening Shift', active_status=True)

    cat = Category.objects.create(name='Drinks')
    product = Product.objects.create(name='Soda', price=Decimal('25.00'), category=cat, stock_quantity=Decimal('50.00'))
    burger = Product.objects.create(name='Burger', price=Decimal('100.00'), category=cat, stock_quantity=Decimal('20.00'))

    free_table = Table.objects.create(name='1', status='free')
    occupied_table = Table.objects.create(
        name='2',
        status='occupied',
        running_total=Decimal('250.00'),
        opener_user=waiter_bob
    )

    sale = Sale.objects.create(
        user=waiter_bob,
        accounting_day=shift_2,
        total=Decimal('250.00'),
        paid_amount=Decimal('0.00'),
        is_paid=False,
        table=occupied_table
    )

    SaleItem.objects.create(sale=sale, product=product, product_name='Soda', unit_price=Decimal('25.00'), qty=Decimal('2.00'), subtotal=Decimal('50.00'), stock_deducted=Decimal('2.0000'))
    SaleItem.objects.create(sale=sale, product=burger, product_name='Burger', unit_price=Decimal('100.00'), qty=Decimal('2.00'), subtotal=Decimal('200.00'), stock_deducted=Decimal('2.0000'))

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
        'superadmin': superadmin,
        'admin': admin_user,
        'waiter_bob': waiter_bob,
        'waiter_alice': waiter_alice,
        'manager': manager,
        'free_table': free_table,
        'occupied_table': occupied_table,
        'shift_1': shift_1,
        'shift_2': shift_2,
        'product': product,
        'burger': burger,
        'sale': sale
    }

@pytest.mark.django_db
class TestTablesInspectionAndPrivilegesSuite:

    def test_occupied_table_locked_to_opener_when_assignment_mode_off(self, client, table_setup):
        """
        When manual table assignment is OFF, free tables can be opened by anyone,
        but once occupied, it is locked strictly to the opener waiter!
        Other waitstaff cannot add rounds to it.
        """
        occupied = table_setup['occupied_table']
        alice = table_setup['waiter_alice']
        bob = table_setup['waiter_bob']
        product = table_setup['product']

        # 1. Waiter Alice (not opener) tries to add a round to Bob's occupied table -> 403 Forbidden!
        client.force_authenticate(user=alice)
        res_alice = client.post('/api/pos/checkout/', {
            "items": [{"product_id": product.id, "variant_id": 0, "name": product.name, "receipt_name": product.name, "qty": "1.00", "price": "25.00"}],
            "table_id": occupied.id,
            "payment_method": "cash"
        }, format='json')
        assert res_alice.status_code == 403
        assert "locked to @waiter_bob" in res_alice.data['error']

        # 2. Waiter Bob (the opener) can add rounds to his own occupied table -> 200 OK!
        client.force_authenticate(user=bob)
        res_bob = client.post('/api/pos/checkout/', {
            "items": [{"product_id": product.id, "variant_id": 0, "name": product.name, "receipt_name": product.name, "qty": "1.00", "price": "25.00"}],
            "table_id": occupied.id,
            "payment_method": "cash"
        }, format='json')
        assert res_bob.status_code == 200

    def test_free_table_accessible_to_any_waitstaff_when_assignment_mode_off(self, client, table_setup):
        """When manual assignment is OFF, any waitstaff can open and order on a free table."""
        free_tbl = table_setup['free_table']
        alice = table_setup['waiter_alice']
        product = table_setup['product']

        client.force_authenticate(user=alice)
        res = client.post('/api/pos/checkout/', {
            "items": [{"product_id": product.id, "variant_id": 0, "name": product.name, "receipt_name": product.name, "qty": "1.00", "price": "25.00"}],
            "table_id": free_tbl.id,
            "payment_method": "cash"
        }, format='json')

        assert res.status_code == 200
        free_tbl.refresh_from_db()
        assert free_tbl.status == 'occupied'
        assert free_tbl.opener_user == alice

    def test_admin_can_place_order_on_table(self, client, table_setup):
        client.force_authenticate(user=table_setup['admin'])
        free_tbl = table_setup['free_table']
        product = table_setup['product']

        payload = {
            "items": [
                {
                    "product_id": product.id,
                    "variant_id": 0,
                    "name": product.name,
                    "receipt_name": product.name,
                    "qty": "2.00",
                    "price": "25.00"
                }
            ],
            "table_id": free_tbl.id,
            "payment_method": "cash"
        }
        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 200
        free_tbl.refresh_from_db()
        assert free_tbl.status == 'occupied'
        assert free_tbl.running_total == Decimal('50.00')

    def test_table_history_endpoint_shift_based_filtering(self, client, table_setup):
        client.force_authenticate(user=table_setup['admin'])
        occupied = table_setup['occupied_table']
        shift_2 = table_setup['shift_2']
        shift_1 = table_setup['shift_1']

        res = client.get(f'/api/tables/{occupied.id}/history/?shift_id={shift_2.id}')
        assert res.status_code == 200
        data = res.data

        assert data['table']['name'] == '2'
        assert data['selected_shift']['id'] == shift_2.id
        assert data['summary']['total_orders'] == 1
        assert data['summary']['total_revenue'] == 250.00
        assert len(data['orders']) == 1
        assert len(data['shifts']) >= 2

        res_empty = client.get(f'/api/tables/{occupied.id}/history/?shift_id={shift_1.id}')
        assert res_empty.status_code == 200
        assert res_empty.data['summary']['total_orders'] == 0
        assert res_empty.data['summary']['total_revenue'] == 0.0
        assert len(res_empty.data['orders']) == 0

    def test_admin_can_inspect_table_orders_summary_read_only(self, client, table_setup):
        client.force_authenticate(user=table_setup['admin'])
        occupied = table_setup['occupied_table']

        res = client.get(f'/api/tables/{occupied.id}/orders_summary/')
        assert res.status_code == 200
        data = res.data

        assert data['table_name'] == '2'
        assert data['running_total'] == 250.00
        assert data['rounds_count'] == 1
        assert len(data['rounds'][0]['items']) == 2
        item_names = [it['product_name'] for it in data['rounds'][0]['items']]
        assert 'Soda' in item_names
        assert 'Burger' in item_names

    def test_admin_is_rejected_from_freeing_or_closing_table(self, client, table_setup):
        client.force_authenticate(user=table_setup['admin'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/free_table/', {'print_receipt': False}, format='json')
        assert res.status_code == 403
        assert 'Administrators can only inspect active table items' in res.data['error']

    def test_admin_is_rejected_from_voiding_table(self, client, table_setup):
        client.force_authenticate(user=table_setup['admin'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/void_tab/', {'reason': 'Test'}, format='json')
        assert res.status_code == 403

    def test_manager_can_void_table_tab_and_free_table(self, client, table_setup):
        client.force_authenticate(user=table_setup['manager'])
        occupied = table_setup['occupied_table']
        product = table_setup['product']
        burger = table_setup['burger']

        product.refresh_from_db()
        burger.refresh_from_db()
        init_soda = product.stock_quantity
        init_burger = burger.stock_quantity

        res = client.post(f'/api/tables/{occupied.id}/void_tab/', {
            'reason': 'Customer left before meal served'
        }, format='json')

        assert res.status_code == 200
        assert res.data['status'] == 'success'

        occupied.refresh_from_db()
        assert occupied.status == 'free'
        assert occupied.running_total == Decimal('0.00')

        product.refresh_from_db()
        burger.refresh_from_db()
        assert product.stock_quantity == init_soda + Decimal('2.0000')
        assert burger.stock_quantity == init_burger + Decimal('2.0000')

    def test_free_table_action_by_server_or_manager(self, client, table_setup):
        client.force_authenticate(user=table_setup['waiter_bob'])
        occupied = table_setup['occupied_table']

        res = client.post(f'/api/tables/{occupied.id}/free_table/', {'print_receipt': False}, format='json')
        assert res.status_code == 200
        assert res.data['status'] == 'success'

        occupied.refresh_from_db()
        assert occupied.status == 'free'
        assert occupied.running_total == Decimal('0.00')
