import pytest
import datetime
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from django.utils import timezone
from api.models import AccountingDay, Expense, ShiftSchedule, Product, Category, Sale
from api.services.shift_service import get_current_active_shift, determine_active_schedule, close_expired_shifts

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def accounting_setup():
    super_admin = User.objects.create_superuser(username='super_admin', password='password123', pin='9999')
    super_admin.role = 'superadmin'
    super_admin.save()

    cashier = User.objects.create_user(username='regular_cashier', password='password123', pin='1234')
    cashier.role = 'cashier'
    cashier.save()

    shift = AccountingDay.objects.create(name='General Shift', shift_type='manual', active_status=True)

    expense = Expense.objects.create(
        accounting_day=shift,
        created_by=super_admin,
        description='Cleaning supplies',
        category='Supplies',
        amount=Decimal('150.00'),
        payment_method='Cash'
    )

    return {
        'admin': super_admin,
        'cashier': cashier,
        'shift': shift,
        'expense': expense
    }

@pytest.mark.django_db
class TestAccountingSuite:

    def test_cashier_denied_accounting_endpoints(self, client, accounting_setup):
        client.force_authenticate(user=accounting_setup['cashier'])
        assert client.get('/api/accounting-days/').status_code == 403
        assert client.get('/api/shift-schedules/').status_code == 403
        assert client.get('/api/expenses/').status_code == 403

    def test_reject_logically_invalid_same_day_shift(self, client, accounting_setup):
        """Rejects shifts that span 1 day (offset=0) but have start_time >= end_time."""
        client.force_authenticate(user=accounting_setup['admin'])

        payload = {
            'name': 'Invalid Overnight as Same Day',
            'start_time': '16:00:00',
            'end_time': '06:00:00',
            'end_day_offset': 0,  # Invalid: cannot end before start on same day
            'is_active': True
        }
        res = client.post('/api/shift-schedules/', payload, format='json')
        assert res.status_code == 400
        assert "cannot start at 16:00 and end at 06:00" in str(res.data)

    def test_super_admin_can_create_automatic_shift_schedule_with_hik_offset(self, client, accounting_setup):
        client.force_authenticate(user=accounting_setup['admin'])

        payload = {
            'name': 'Night Shift',
            'start_time': '20:00:00',
            'end_time': '04:00:00',
            'end_day_offset': 1,  # Valid overnight
            'is_active': True
        }
        res = client.post('/api/shift-schedules/', payload, format='json')
        assert res.status_code == 201
        sched = ShiftSchedule.objects.get(name='Night Shift')
        assert sched.end_day_offset == 1

    def test_overnight_next_day_shift_seamless_continuation(self):
        AccountingDay.objects.all().delete()
        ShiftSchedule.objects.all().delete()

        sched = ShiftSchedule.objects.create(
            name='Night Lounge',
            start_time=datetime.time(20, 0),
            end_time=datetime.time(4, 0),
            end_day_offset=1,
            is_active=True
        )

        tz = timezone.get_current_timezone()

        dt_evening = timezone.make_aware(datetime.datetime(2026, 12, 21, 22, 0), tz)
        shift_evening = get_current_active_shift(auto_rotate=True, now_dt=dt_evening)
        assert shift_evening.active_status is True
        assert shift_evening.schedule_id == sched.id
        assert 'Night Lounge (+1D)' in shift_evening.name

        dt_past_midnight = timezone.make_aware(datetime.datetime(2026, 12, 22, 2, 0), tz)
        shift_midnight = get_current_active_shift(auto_rotate=True, now_dt=dt_past_midnight)
        assert shift_midnight.id == shift_evening.id
        assert shift_midnight.active_status is True

        dt_grace = timezone.make_aware(datetime.datetime(2026, 12, 22, 4, 15), tz)
        sched_found, in_grace, _, _, _ = determine_active_schedule(dt_grace)
        assert sched_found.id == sched.id
        assert in_grace is True

        dt_closed = timezone.make_aware(datetime.datetime(2026, 12, 22, 4, 40), tz)
        shift_closed = get_current_active_shift(auto_rotate=True, now_dt=dt_closed)

        shift_evening.refresh_from_db()
        assert shift_evening.active_status is False
        assert shift_closed.shift_type == 'default'
