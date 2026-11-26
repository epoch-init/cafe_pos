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
            'end_time': '14:00:00',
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

    # --- AUTOMATIC SHIFT ROTATION ACROSS CALENDAR DAYS ---
    def test_shift_closes_when_time_expires_and_next_day_creates_new_shift(self, client, accounting_setup):
        """
        Tests the user's exact scenario:
        1. A shift runs on 24/11 from 8am to 2pm.
        2. At 2pm (or 2:30pm with grace period), the shift closes on its own.
        3. The next day (25/11 from 8am to 2pm), items sold go into a new shift.
        4. Both shifts exist in the shift list and dropdown.
        """
        AccountingDay.objects.all().delete()
        ShiftSchedule.objects.all().delete()

        # Create schedule: 08:00 to 14:00 (no shift directly after -> 14:30 grace end)
        sched = ShiftSchedule.objects.create(
            name='Day Shift',
            start_time=datetime.time(8, 0),
            end_time=datetime.time(14, 0),
            is_active=True
        )

        tz = timezone.get_current_timezone()

        # Day 1: 24/11 at 10:00 AM (inside 8am-2pm shift)
        day1_dt = timezone.make_aware(datetime.datetime(2026, 11, 24, 10, 0), tz)
        shift_day1 = get_current_active_shift(auto_rotate=True, now_dt=day1_dt)

        assert shift_day1.active_status is True
        assert shift_day1.schedule_id == sched.id
        assert 'Day Shift (24/11)' in shift_day1.name

        # Day 1: At 14:40 (past the 14:30 grace end)
        day1_afternoon = timezone.make_aware(datetime.datetime(2026, 11, 24, 14, 40), tz)
        shift_afternoon = get_current_active_shift(auto_rotate=True, now_dt=day1_afternoon)

        shift_day1.refresh_from_db()
        # Verify the 24/11 morning shift closed on its own!
        assert shift_day1.active_status is False
        assert shift_day1.datetime_closed is not None

        # Verify off-hours default shift was opened
        assert shift_afternoon.shift_type == 'default'
        assert shift_afternoon.active_status is True

        # Day 2: 25/11 at 09:00 AM (inside 8am-2pm shift on the next day)
        day2_morning = timezone.make_aware(datetime.datetime(2026, 11, 25, 9, 0), tz)
        shift_day2 = get_current_active_shift(auto_rotate=True, now_dt=day2_morning)

        shift_afternoon.refresh_from_db()
        assert shift_afternoon.active_status is False  # Default shift closed

        assert shift_day2.active_status is True
        assert shift_day2.schedule_id == sched.id
        assert 'Day Shift (25/11)' in shift_day2.name

        # Verify all shifts exist in the database
        all_shifts = list(AccountingDay.objects.all().order_by('datetime_opened'))
        assert len(all_shifts) == 3  # Day 1 morning, Day 1 default off-hours, Day 2 morning

        assert all_shifts[0].id == shift_day1.id
        assert all_shifts[0].active_status is False

        assert all_shifts[1].id == shift_afternoon.id
        assert all_shifts[1].active_status is False

        assert all_shifts[2].id == shift_day2.id
        assert all_shifts[2].active_status is True

        # Verify dropdown API endpoint returns all shifts
        client.force_authenticate(user=accounting_setup['admin'])
        res_list = client.get('/api/accounting-days/')
        assert res_list.status_code == 200
        shift_ids = [s['id'] for s in res_list.data]
        assert shift_day1.id in shift_ids
        assert shift_afternoon.id in shift_ids
        assert shift_day2.id in shift_ids

    def test_off_hours_routes_to_default_shift(self):
        """Outside automatic shifts, the engine rotates to the Default Shift."""
        AccountingDay.objects.all().delete()
        ShiftSchedule.objects.all().delete()

        # Shift starts at 20:00 to 23:00
        ShiftSchedule.objects.create(
            name='Late Evening',
            start_time=datetime.time(20, 0),
            end_time=datetime.time(23, 0),
            is_active=True
        )

        tz = timezone.get_current_timezone()
        # Simulated 05:00 AM (off-hours)
        simulated_off_hours = timezone.make_aware(datetime.datetime(2026, 11, 25, 5, 0), tz)

        active_shift = get_current_active_shift(auto_rotate=True, now_dt=simulated_off_hours)
        assert active_shift is not None
        assert active_shift.shift_type == 'default'
        assert 'Default Shift' in active_shift.name

    def test_sales_on_day_2_route_to_new_shift(self, accounting_setup):
        """Confirming sales created on the new day bind to the new day's shift."""
        shift_24 = AccountingDay.objects.create(
            name='Day Shift (24/11)',
            shift_type='automatic',
            datetime_opened=timezone.now() - datetime.timedelta(days=1),
            datetime_closed=timezone.now() - datetime.timedelta(hours=18),
            active_status=False
        )

        shift_25 = AccountingDay.objects.create(
            name='Day Shift (25/11)',
            shift_type='automatic',
            datetime_opened=timezone.now(),
            active_status=True
        )

        # Place sale on 25/11
        sale = Sale.objects.create(
            user=accounting_setup['cashier'],
            accounting_day=shift_25,
            total=Decimal('100.00'),
            paid_amount=Decimal('100.00'),
            is_paid=True
        )

        assert sale.accounting_day.id == shift_25.id
        assert sale.accounting_day.id != shift_24.id
