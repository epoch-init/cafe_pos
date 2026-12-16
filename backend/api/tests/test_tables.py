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
        'admin': admin,
        'waiter_bob': waiter_bob,
        'waiter_alice': waiter_alice,
        'cashier': cashier,
        'free_table': free_table,
        'occupied_table': occupied_table,
        'order': order,
        'product': product,
        'burger': burger,
        'sale': sale
    }

@pytest.mark.django_db
class TestTablesSuite:

    def test_settle_payment_without_tax(self, client, table_setup):
        """Verifies table settlement returns complete items with prices treated as all-inclusive."""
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
        assert data['total'] == 250.00
        assert len(data['items']) == 2

        item_names = [i['name'] for i in data['items']]
        assert 'Soda' in item_names
        assert 'Burger' in item_names

    def test_void_tab_action_frees_table_and_restores_inventory(self, client, table_setup):
        """Verifies calling void_tab on TableViewSet immediately frees table and restores stock."""
        client.force_authenticate(user=table_setup['waiter_bob'])
        occupied = table_setup['occupied_table']
        product = table_setup['product']
        burger = table_setup['burger']

        product.refresh_from_db()
        burger.refresh_from_db()
        init_soda = product.stock_quantity
        init_burger = burger.stock_quantity

        res = client.post(f'/api/tables/{occupied.id}/void_tab/', {
            'reason': 'Guest left before serving'
        }, format='json')

        assert res.status_code == 200
        assert res.data['status'] == 'success'

        occupied.refresh_from_db()
        assert occupied.status == 'free'
        assert occupied.running_total == Decimal('0.00')
        assert occupied.opener_user is None

        product.refresh_from_db()
        burger.refresh_from_db()
        assert product.stock_quantity == init_soda + Decimal('2.0000')
        assert burger.stock_quantity == init_burger + Decimal('2.0000')

        sale = table_setup['sale']
        sale.refresh_from_db()
        assert sale.is_void is True
        assert sale.void_reason == 'Guest left before serving'
