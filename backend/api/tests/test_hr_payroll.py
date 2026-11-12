import pytest
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Salary, SalaryAdjustment

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def hr_setup():
    admin = User.objects.create_superuser(username='super_admin', password='password123', pin='9999')
    admin.role = 'admin'
    admin.save()

    cashier = User.objects.create_user(username='cashier_one', password='password123', pin='1234')
    cashier.role = 'cashier'
    cashier.save()

    bartender = User.objects.create_user(username='bartender_sam', role='bartender', pin='1234')
    salary = Salary.objects.create(
        user=bartender,
        base_salary=Decimal('4500.00'),
        pay_day=30,
        current_debt=Decimal('100.00'),
        current_bonus=Decimal('50.00')
    )

    return {
        'admin': admin,
        'cashier': cashier,
        'bartender': bartender,
        'salary': salary
    }

@pytest.mark.django_db
class TestHRPayrollSuite:

    def test_hr_permissions(self, client, hr_setup):
        """Non-admin users cannot access HR or Salary endpoints."""
        client.force_authenticate(user=hr_setup['cashier'])

        res_users = client.get('/api/hr-users/')
        assert res_users.status_code == 403

        res_salaries = client.get('/api/salaries/')
        assert res_salaries.status_code == 403

    def test_onboard_staff_creates_user(self, client, hr_setup):
        """Admin can onboard a new staff user via HR."""
        client.force_authenticate(user=hr_setup['admin'])

        payload = {
            'username': 'server_sarah',
            'role': 'server',
            'is_active_user': True
        }
        res = client.post('/api/hr-users/', payload, format='json')
        assert res.status_code == 201
        user_id = res.data['id']

        user = User.objects.get(id=user_id)
        assert user.role == 'server'
        assert user.has_usable_password() is False # Staff use PINs

    def test_salary_adjust_bonus_and_debt(self, client, hr_setup):
        """Adjusting bonus and debt accurately modifies balances and creates logs."""
        client.force_authenticate(user=hr_setup['admin'])
        salary = hr_setup['salary']

        # Add Bonus
        res_bonus = client.post(f'/api/salaries/{salary.id}/adjust/', {
            'type': 'bonus',
            'amount': '150.00',
            'description': 'Overtime tip share'
        }, format='json')
        assert res_bonus.status_code == 200

        salary.refresh_from_db()
        assert salary.current_bonus == Decimal('200.00') # 50 + 150

        # Add Debt
        res_debt = client.post(f'/api/salaries/{salary.id}/adjust/', {
            'type': 'debt',
            'amount': '50.00',
            'description': 'Register shortage'
        }, format='json')
        assert res_debt.status_code == 200

        salary.refresh_from_db()
        assert salary.current_debt == Decimal('150.00') # 100 + 50

        # Verify SalaryAdjustment logs
        adjustments = SalaryAdjustment.objects.filter(user=salary.user)
        assert adjustments.count() == 2

    def test_salary_adjust_validation(self, client, hr_setup):
        """Rejects invalid adjustment types and non-positive or corrupted amounts."""
        client.force_authenticate(user=hr_setup['admin'])
        salary = hr_setup['salary']

        # Negative amount
        res_neg = client.post(f'/api/salaries/{salary.id}/adjust/', {
            'type': 'bonus',
            'amount': '-50.00'
        }, format='json')
        assert res_neg.status_code == 400

        # Invalid type
        res_bad_type = client.post(f'/api/salaries/{salary.id}/adjust/', {
            'type': 'stipend',
            'amount': '100.00'
        }, format='json')
        assert res_bad_type.status_code == 400

        # Non-numeric amount
        res_bad_val = client.post(f'/api/salaries/{salary.id}/adjust/', {
            'type': 'bonus',
            'amount': 'one_hundred'
        }, format='json')
        assert res_bad_val.status_code == 400

    def test_salary_finalize_payout(self, client, hr_setup):
        """Finalizing payout resets debt and bonus to 0.00 and logs payment action."""
        client.force_authenticate(user=hr_setup['admin'])
        salary = hr_setup['salary']

        assert salary.current_debt > 0
        assert salary.current_bonus > 0

        res = client.post(f'/api/salaries/{salary.id}/finalize/', format='json')
        assert res.status_code == 200

        salary.refresh_from_db()
        assert salary.current_debt == Decimal('0.00')
        assert salary.current_bonus == Decimal('0.00')

        # Payment log created
        payment_log = SalaryAdjustment.objects.filter(user=salary.user, type='payment').first()
        assert payment_log is not None
        assert 'Final Payment' in payment_log.description
