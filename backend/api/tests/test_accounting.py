import pytest
import datetime
from decimal import Decimal
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from django.utils import timezone
from api.models import AccountingDay, Expense, ShiftSchedule
from api.services.shift_service import get_current_active_shift, determine_active_schedule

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

    # --- PERMISSION BOUNDARIES ---
    def test_cashier_denied_accounting_endpoints(self, client, accounting_setup):
        """Cashiers cannot view or alter shifts, schedules, or expenses."""
        client.force_authenticate(user=accounting_setup['cashier'])
        
        assert client.get('/api/accounting-days/').status_code == 403
        assert client.get('/api/shift-schedules/').status_code == 403
        assert client.get('/api/expenses/').status_code == 403

    # --- SHIFTS & SCHEDULE CRUD ---
    def test_super_admin_can_create_automatic_shift_schedule(self, client, accounting_setup):
        """Super-admin can configure automatic shift schedules."""
        client.force_authenticate(user=accounting_setup['admin'])

        payload = {
            'name': 'Morning Shift',
            'start_time': '08:00:00',
            'end_time': '16:00:00',
            'is_active': True
        }
        res = client.post('/api/shift-schedules/', payload, format='json')
        assert res.status_code == 201
        assert ShiftSchedule.objects.filter(name='Morning Shift').exists()

    def test_current_shift_endpoint_and_heartbeat(self, client, accounting_setup):
        """current_shift returns active shift and automated status."""
        client.force_authenticate(user=accounting_setup['admin'])

        res = client.get('/api/accounting-days/current_shift/')
        assert res.status_code == 200
        assert res.data['active_shift']['id'] == accounting_setup['shift'].id

        # Heartbeat check
        res_hb = client.post('/api/accounting-days/check_shift/')
        assert res_hb.status_code == 200
        assert res_hb.data['status'] == 'ok'

    # --- AUTOMATED SHIFT ENGINE & 30-MIN GRACE PERIOD ---
    def test_automatic_shift_activation_at_scheduled_time(self):
        """Shift activates automatically when local time is inside schedule window."""
        AccountingDay.objects.all().delete()
        ShiftSchedule.objects.all().delete()

        sched = ShiftSchedule.objects.create(
            name='Lunch Shift',
            start_time=datetime.time(11, 0),
            end_time=datetime.time(15, 0),
            is_active=True
        )

        test_now = timezone.make_aware(datetime.datetime(2026, 11, 24, 12, 30))
        matching_sched, in_grace = determine_active_schedule(test_now)

        assert matching_sched is not None
        assert matching_sched.id == sched.id
        assert in_grace is False

    def test_30_min_grace_period_honored_when_no_following_shift(self):
        """Honors 30-minute handover buffer after end_time when no direct shift follows."""
        ShiftSchedule.objects.all().delete()

        sched = ShiftSchedule.objects.create(
            name='Afternoon Shift',
            start_time=datetime.time(12, 0),
            end_time=datetime.time(16, 0),
            is_active=True
        )

        # 16:15 is inside the 30-min grace period (16:00 - 16:30)
        test_now = timezone.make_aware(datetime.datetime(2026, 11, 24, 16, 15))
        matching_sched, in_grace = determine_active_schedule(test_now)

        assert matching_sched is not None
        assert matching_sched.id == sched.id
        assert in_grace is True

        # 16:35 is past grace period -> No automatic shift matches
        test_past = timezone.make_aware(datetime.datetime(2026, 11, 24, 16, 35))
        past_sched, _ = determine_active_schedule(test_past)
        assert past_sched is None

    def test_no_grace_period_if_direct_following_shift_exists(self):
        """If Shift B immediately follows Shift A at 16:00, Shift B activates directly."""
        ShiftSchedule.objects.all().delete()

        ShiftSchedule.objects.create(
            name='Shift A',
            start_time=datetime.time(8, 0),
            end_time=datetime.time(16, 0),
            is_active=True
        )
        sched_b = ShiftSchedule.objects.create(
            name='Shift B',
            start_time=datetime.time(16, 0),
            end_time=datetime.time(0, 0),
            is_active=True
        )

        # At exactly 16:05, Shift B is active directly without grace extension on Shift A
        test_now = timezone.make_aware(datetime.datetime(2026, 11, 24, 16, 5))
        matching_sched, in_grace = determine_active_schedule(test_now)

        assert matching_sched is not None
        assert matching_sched.id == sched_b.id
        assert in_grace is False

    def test_off_hours_routes_to_default_shift(self):
        """Outside automatic shifts, the engine rotates to the Default Shift."""
        AccountingDay.objects.all().delete()
        ShiftSchedule.objects.all().delete()

        # Shift starts at 20:00
        ShiftSchedule.objects.create(
            name='Late Evening',
            start_time=datetime.time(20, 0),
            end_time=datetime.time(23, 0),
            is_active=True
        )

        # Currently 05:00 AM (off-hours)
        active_shift = get_current_active_shift(auto_rotate=True)
        assert active_shift is not None
        assert active_shift.shift_type == 'default'
        assert 'Default Shift' in active_shift.name
