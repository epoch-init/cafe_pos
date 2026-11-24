import pytest
from decimal import Decimal
from datetime import timedelta
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from django.utils import timezone
from api.models import AccountingDay, Category, Product, Sale, SaleItem, Expense

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def reports_setup():
    admin = User.objects.create_superuser(username='report_admin', password='password123', pin='9999')
    admin.role = 'admin'
    admin.save()

    cashier = User.objects.create_user(username='cashier_dan', role='cashier', pin='1234')

    shift = AccountingDay.objects.create(
        name='Main Bar Shift',
        shift_type='manual',
        datetime_opened=timezone.now() - timedelta(hours=6),
        datetime_closed=timezone.now(),
        active_status=False
    )

    cat_beer = Category.objects.create(name='Beer')
    cat_liquor = Category.objects.create(name='Liquor')

    p_beer = Product.objects.create(name='Heineken', category=cat_beer, price=Decimal('80.00'), shots_per_unit=Decimal('1.00'))
    p_gin = Product.objects.create(name='Gin Bottle', category=cat_liquor, price=Decimal('600.00'), shots_per_unit=Decimal('26.00'))

    # Completed sale by Dan
    sale_1 = Sale.objects.create(
        user=cashier,
        accounting_day=shift,
        total=Decimal('240.00'),
        paid_amount=Decimal('240.00'),
        created_at=timezone.now() - timedelta(hours=3),
        is_void=False
    )
    SaleItem.objects.create(
        sale=sale_1,
        product=p_beer,
        product_name='Heineken',
        unit_price=Decimal('80.00'),
        qty=Decimal('3.00'),
        subtotal=Decimal('240.00'),
        stock_deducted=Decimal('3.0000')
    )

    # Completed sale by Admin with liquor pour
    sale_2 = Sale.objects.create(
        user=admin,
        accounting_day=shift,
        total=Decimal('300.00'),
        paid_amount=Decimal('300.00'),
        created_at=timezone.now() - timedelta(hours=2),
        is_void=False
    )
    SaleItem.objects.create(
        sale=sale_2,
        product=p_gin,
        product_name='Gin (Half Bottle)',
        unit_price=Decimal('300.00'),
        qty=Decimal('1.00'),
        subtotal=Decimal('300.00'),
        stock_deducted=Decimal('0.5000')
    )

    # Voided sale by Dan
    void_sale = Sale.objects.create(
        user=cashier,
        accounting_day=shift,
        total=Decimal('80.00'),
        paid_amount=Decimal('80.00'),
        created_at=timezone.now() - timedelta(hours=1),
        is_void=True
    )
    SaleItem.objects.create(
        sale=void_sale,
        product=p_beer,
        product_name='Heineken',
        unit_price=Decimal('80.00'),
        qty=Decimal('1.00'),
        subtotal=Decimal('80.00'),
        stock_deducted=Decimal('1.0000')
    )

    # Operational Expense during shift
    Expense.objects.create(
        accounting_day=shift,
        created_by=admin,
        description='Ice delivery',
        category='Supplies',
        amount=Decimal('40.00'),
        payment_method='Cash',
        voided=False
    )

    return {
        'admin': admin,
        'cashier': cashier,
        'shift': shift,
        'p_beer': p_beer,
        'p_gin': p_gin
    }

@pytest.mark.django_db
class TestReportsSuite:

    def test_reports_permission_lock(self, client, reports_setup):
        """Cashiers are rejected with 403 on all analytics endpoints."""
        client.force_authenticate(user=reports_setup['cashier'])

        assert client.get('/api/reports/dashboard/').status_code == 403
        assert client.get(f"/api/reports/z-report/{reports_setup['shift'].id}/").status_code == 403
        assert client.get('/api/reports/bottle-equivalent/').status_code == 403
        assert client.get('/api/reports/staff-performance/').status_code == 403

    def test_dashboard_aggregations(self, client, reports_setup):
        """Dashboard returns correct totals, hourly trends, and top products."""
        client.force_authenticate(user=reports_setup['admin'])

        res = client.get('/api/reports/dashboard/')
        assert res.status_code == 200
        data = res.data

        assert data['summary']['revenue'] == 540.00
        assert data['summary']['orders'] == 2
        assert data['summary']['voided'] == 80.00

        top_product_names = [p['name'] for p in data['top_products']]
        assert 'Heineken' in top_product_names
        assert len(data['trend']) >= 1
        assert len(data['hourly']) >= 1

    def test_total_z_report_snapshot_with_items_sold(self, client, reports_setup):
        """Total Z-Report computes overall drawer balance, category breakdown, and itemized sales."""
        admin = reports_setup['admin']
        shift = reports_setup['shift']
        client.force_authenticate(user=admin)

        res = client.get(f'/api/reports/z-report/{shift.id}/')
        assert res.status_code == 200
        data = res.data

        # Financials
        financials = data['financials']
        assert financials['gross_sales'] == 620.00
        assert financials['voids'] == 80.00
        assert financials['net_sales'] == 540.00
        assert financials['expenses'] == 40.00
        assert financials['expected_drawer'] == 500.00

        # Scope
        assert data['employee'] is None
        assert len(data['employees']) == 2
        employee_names = [e['username'] for e in data['employees']]
        assert 'report_admin' in employee_names
        assert 'cashier_dan' in employee_names

        # Itemized sales breakdown
        items_map = {item['name']: item for item in data['items_sold']}
        assert 'Heineken' in items_map
        assert items_map['Heineken']['quantity'] == 3.0
        assert items_map['Heineken']['unit_price'] == 80.00
        assert items_map['Heineken']['total_price'] == 240.00

        assert 'Gin (Half Bottle)' in items_map
        assert items_map['Gin (Half Bottle)']['quantity'] == 1.0
        assert items_map['Gin (Half Bottle)']['unit_price'] == 300.00
        assert items_map['Gin (Half Bottle)']['total_price'] == 300.00

    def test_per_employee_z_report(self, client, reports_setup):
        """Filtering Z-Report by employee calculates only that staff member's drawer and items."""
        admin = reports_setup['admin']
        cashier = reports_setup['cashier']
        shift = reports_setup['shift']
        client.force_authenticate(user=admin)

        # Query Dan's specific Z-Report
        res = client.get(f'/api/reports/z-report/{shift.id}/?user_id={cashier.id}')
        assert res.status_code == 200
        data = res.data

        assert data['employee']['id'] == cashier.id
        assert data['employee']['username'] == 'cashier_dan'

        # Dan only sold Heineken (3 completed + 1 voided)
        financials = data['financials']
        assert financials['gross_sales'] == 320.00
        assert financials['voids'] == 80.00
        assert financials['net_sales'] == 240.00
        assert financials['expenses'] == 0.00
        assert financials['expected_drawer'] == 240.00

        items_map = {item['name']: item for item in data['items_sold']}
        assert 'Heineken' in items_map
        assert 'Gin (Half Bottle)' not in items_map
        assert items_map['Heineken']['quantity'] == 3.0
        assert items_map['Heineken']['total_price'] == 240.00

    def test_z_report_not_found(self, client, reports_setup):
        """Invalid shift ID returns 404."""
        client.force_authenticate(user=reports_setup['admin'])
        res = client.get('/api/reports/z-report/999999/')
        assert res.status_code == 404

    def test_z_report_invalid_employee(self, client, reports_setup):
        """Invalid user_id returns 404."""
        client.force_authenticate(user=reports_setup['admin'])
        res = client.get(f"/api/reports/z-report/{reports_setup['shift'].id}/?user_id=999999")
        assert res.status_code == 404
        assert 'Employee not found' in res.data['error']

    def test_bottle_equivalent_aggregation(self, client, reports_setup):
        """Pour cost calculates fractional bottle consumption from stock_deducted."""
        client.force_authenticate(user=reports_setup['admin'])

        res = client.get('/api/reports/bottle-equivalent/')
        assert res.status_code == 200
        data = res.data

        items = {item['product']: item for item in data}
        assert 'Heineken' in items
        assert items['Heineken']['bottles_consumed'] == 3.0
        assert items['Heineken']['revenue'] == 240.0

        assert 'Gin Bottle' in items
        assert items['Gin Bottle']['bottles_consumed'] == 0.5
        assert items['Gin Bottle']['revenue'] == 300.0

    def test_staff_performance_metrics(self, client, reports_setup):
        """Computes per-staff sales, average tickets, and void accountability."""
        client.force_authenticate(user=reports_setup['admin'])

        res = client.get('/api/reports/staff-performance/')
        assert res.status_code == 200
        data = res.data

        staff_map = {s['username']: s for s in data}
        assert 'cashier_dan' in staff_map
        dan = staff_map['cashier_dan']
        assert dan['orders'] == 1
        assert dan['revenue'] == 240.00
        assert dan['void_count'] == 1
        assert dan['void_amount'] == 80.00
