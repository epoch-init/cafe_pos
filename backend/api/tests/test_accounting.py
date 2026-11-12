import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import AccountingDay, Expense

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def accounting_setup():
    admin = User.objects.create_superuser(username='boss_admin', password='password123', pin='9999')
    admin.role = 'admin'
    admin.save()

    cashier = User.objects.create_user(username='regular_cashier', password='password123', pin='1234')
    cashier.role = 'cashier'
    cashier.save()

    shift = AccountingDay.objects.create(active_status=True)

    expense = Expense.objects.create(
        accounting_day=shift,
        created_by=admin,
        description='Cleaning supplies',
        category='Supplies',
        amount=Decimal('150.00'),
        payment_method='Cash'
    )

    return {
        'admin': admin,
        'cashier': cashier,
        'shift': shift,
        'expense': expense
    }

@pytest.mark.django_db
class TestAccountingSuite:

    # --- PERMISSION BOUNDARIES ---
    def test_cashier_denied_accounting_endpoints(self, client, accounting_setup):
        """Cashiers cannot view or alter shifts or expenses."""
        client.force_authenticate(user=accounting_setup['cashier'])
        
        res_days = client.get('/api/accounting-days/')
        assert res_days.status_code == 403

        res_exp = client.get('/api/expenses/')
        assert res_exp.status_code == 403

    # --- SHIFTS (ACCOUNTING DAYS) ---
    def test_admin_shift_management(self, client, accounting_setup):
        """Admin can list shifts and view active status."""
        client.force_authenticate(user=accounting_setup['admin'])
        res = client.get('/api/accounting-days/')
        assert res.status_code == 200
        assert len(res.data) >= 1

    def test_close_active_day_success(self, client, accounting_setup):
        """Closing active shift closes current and creates a new active shift."""
        admin = accounting_setup['admin']
        shift = accounting_setup['shift']
        client.force_authenticate(user=admin)

        res = client.post('/api/accounting-days/close_active_day/')
        assert res.status_code == 200
        assert res.data['status'] == 'success'
        assert res.data['closed_day_id'] == shift.id

        # Verify old shift is closed
        shift.refresh_from_db()
        assert shift.active_status is False
        assert shift.datetime_closed is not None

        # Verify new shift is created and active
        new_shift_id = res.data['new_active_day_id']
        new_shift = AccountingDay.objects.get(id=new_shift_id)
        assert new_shift.active_status is True
        assert new_shift.datetime_closed is None

    def test_close_active_day_fails_if_none_active(self, client, accounting_setup):
        """Fails gracefully if no shift is currently open."""
        admin = accounting_setup['admin']
        AccountingDay.objects.all().update(active_status=False)

        client.force_authenticate(user=admin)
        res = client.post('/api/accounting-days/close_active_day/')
        assert res.status_code == 400
        assert 'No active accounting day' in res.data['error']

    # --- EXPENSES ---
    def test_admin_expense_lifecycle(self, client, accounting_setup):
        """Admin can create expenses, auto-assigning created_by."""
        admin = accounting_setup['admin']
        shift = accounting_setup['shift']
        client.force_authenticate(user=admin)

        payload = {
            'accounting_day': shift.id,
            'description': 'Fresh mint leaves',
            'category': 'Supplies',
            'amount': '80.00',
            'payment_method': 'Cash'
        }
        res = client.post('/api/expenses/', payload, format='json')
        assert res.status_code == 201
        exp_id = res.data['id']

        exp = Expense.objects.get(id=exp_id)
        assert exp.created_by == admin
        assert exp.amount == Decimal('80.00')

        # Admin can delete expense
        res_del = client.delete(f'/api/expenses/{exp_id}/')
        assert res_del.status_code == 204
        assert not Expense.objects.filter(id=exp_id).exists()
