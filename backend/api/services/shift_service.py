import datetime
from django.utils import timezone
from django.db import transaction
from api.models import AccountingDay, ShiftSchedule

GRACE_PERIOD_MINUTES = 30

def has_direct_following_shift(schedule, active_schedules, base_date):
    """
    Checks if another active shift begins directly at or within 1 minute of this schedule occurrence's end_time.
    If so, no 30-min handover grace period is required because the next shift takes over immediately.
    """
    target_time = schedule.end_time
    target_date = base_date + datetime.timedelta(days=schedule.end_day_offset)

    for other in active_schedules:
        if other.id == schedule.id:
            continue
        # Compare if other shift's start time coincides with this schedule's end time
        if other.start_time.hour == target_time.hour and other.start_time.minute == target_time.minute:
            return True
    return False

def get_effective_end_dt(schedule, base_date, active_schedules, tz):
    """
    Computes (scheduled_end_dt, effective_end_dt, has_grace).
    Uses schedule.end_day_offset (0 = Current Day, 1 = Next Day, etc.).
    """
    end_date = base_date + datetime.timedelta(days=schedule.end_day_offset)
    scheduled_end = timezone.make_aware(datetime.datetime.combine(end_date, schedule.end_time), tz)

    if has_direct_following_shift(schedule, active_schedules, base_date):
        return scheduled_end, scheduled_end, False

    effective_end = scheduled_end + datetime.timedelta(minutes=GRACE_PERIOD_MINUTES)
    return scheduled_end, effective_end, True

def get_schedule_window_for_dt(schedule, dt, active_schedules):
    """
    Given an aware datetime `dt` (in local timezone) and a `ShiftSchedule`, determine if `dt`
    falls within an active occurrence window of this schedule.
    Supports single-day shifts, midnight crossovers, and HIK-style multi-day offsets (end_day_offset >= 1).
    Returns: (is_inside, window_start_dt, window_end_dt, in_grace_period, cycle_date)
    """
    tz = timezone.get_current_timezone()
    base_date = dt.date()
    max_days_back = max(1, schedule.end_day_offset + 1)

    # Search window occurrences anchored from today back to (today - max_days_back)
    for days_back in range(max_days_back + 1):
        candidate_start_date = base_date - datetime.timedelta(days=days_back)
        window_start = timezone.make_aware(datetime.datetime.combine(candidate_start_date, schedule.start_time), tz)
        scheduled_end, effective_end, has_grace = get_effective_end_dt(schedule, candidate_start_date, active_schedules, tz)

        # Make sure the end window strictly occurs after start window
        if effective_end <= window_start:
            effective_end += datetime.timedelta(days=1)
            scheduled_end += datetime.timedelta(days=1)

        if window_start <= dt < effective_end:
            in_grace = dt >= scheduled_end if has_grace else False
            return True, window_start, effective_end, in_grace, candidate_start_date

    return False, None, None, False, None

def determine_active_schedule(now_dt=None):
    """
    Evaluates active ShiftSchedules against local time.
    Returns (matching_schedule, in_grace, window_start, window_end, cycle_date).
    """
    if now_dt is None:
        now_dt = timezone.localtime(timezone.now())

    active_schedules = list(ShiftSchedule.objects.filter(is_active=True))

    for schedule in active_schedules:
        is_inside, win_start, win_end, in_grace, cycle_date = get_schedule_window_for_dt(schedule, now_dt, active_schedules)
        if is_inside:
            return schedule, in_grace, win_start, win_end, cycle_date

    return None, False, None, None, None

def close_expired_shifts(local_now=None):
    """
    Finds any active AccountingDay whose scheduled occurrence window has ended,
    and marks them closed with proper datetime_closed timestamps.
    """
    if local_now is None:
        local_now = timezone.localtime(timezone.now())

    active_schedules = list(ShiftSchedule.objects.filter(is_active=True))
    active_shifts = AccountingDay.objects.filter(active_status=True)

    for shift in active_shifts:
        opened_local = timezone.localtime(shift.datetime_opened)
        should_close = False
        closing_time = local_now

        if shift.shift_type == 'automatic' and shift.schedule:
            is_inside, win_start, win_end, _, _ = get_schedule_window_for_dt(shift.schedule, opened_local, active_schedules)
            if win_end and local_now >= win_end:
                should_close = True
                closing_time = min(win_end, local_now)
            elif not is_inside:
                should_close = True
        elif shift.shift_type == 'default':
            matching_sched, _, _, _, _ = determine_active_schedule(local_now)
            if matching_sched:
                should_close = True
            elif opened_local.date() < local_now.date():
                should_close = True

        if should_close:
            shift.active_status = False
            shift.datetime_closed = closing_time
            shift.save()

@transaction.atomic
def get_current_active_shift(auto_rotate=True, now_dt=None):
    """
    Zero-RAM, event-driven shift rotation engine.
    Ensures active shift belongs strictly to the CURRENT time cycle and closes expired ones.
    Accepts an optional now_dt for simulated test environments.
    """
    if now_dt is None:
        now = timezone.now()
        local_now = timezone.localtime(now)
    else:
        now = now_dt
        local_now = timezone.localtime(now_dt) if timezone.is_aware(now_dt) else timezone.make_aware(now_dt)

    has_any_schedules = ShiftSchedule.objects.filter(is_active=True).exists()

    if not has_any_schedules:
        return AccountingDay.objects.filter(active_status=True).last()

    if not auto_rotate:
        return AccountingDay.objects.filter(active_status=True).last()

    # Step 1: Close any active shift whose window cycle has ended
    close_expired_shifts(local_now)

    # Step 2: Determine if current time falls within an automatic schedule window
    matching_sched, in_grace, win_start, win_end, cycle_date = determine_active_schedule(local_now)

    active_shift = AccountingDay.objects.select_for_update().filter(active_status=True).last()

    if matching_sched:
        # Check if the active shift is for THIS schedule and THIS current window occurrence
        if (active_shift and 
            active_shift.shift_type == 'automatic' and 
            active_shift.schedule_id == matching_sched.id and 
            win_start and 
            active_shift.datetime_opened >= win_start):
            return active_shift

        # If an active shift exists that doesn't match this window, close it
        if active_shift:
            active_shift.active_status = False
            active_shift.datetime_closed = now
            active_shift.save()

        # Open brand new automatic shift for this cycle
        date_str = (cycle_date or local_now.date()).strftime('%d/%m')
        multi_day_tag = f" (+{matching_sched.end_day_offset}D)" if matching_sched.end_day_offset > 0 else ""
        new_shift = AccountingDay.objects.create(
            name=f"{matching_sched.name}{multi_day_tag} ({date_str})",
            shift_type='automatic',
            schedule=matching_sched,
            datetime_opened=now,
            active_status=True
        )
        return new_shift

    else:
        # Outside automatic shifts -> Off-hours Default Shift
        if (active_shift and 
            active_shift.shift_type == 'default' and 
            timezone.localtime(active_shift.datetime_opened).date() == local_now.date()):
            return active_shift

        # Close any previous shift
        if active_shift:
            active_shift.active_status = False
            active_shift.datetime_closed = now
            active_shift.save()

        date_str = local_now.strftime('%d/%m')
        default_shift = AccountingDay.objects.create(
            name=f"Default Shift ({date_str})",
            shift_type='default',
            schedule=None,
            datetime_opened=now,
            active_status=True
        )
        return default_shift
