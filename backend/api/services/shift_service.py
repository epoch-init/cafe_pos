import datetime
from django.utils import timezone
from django.db import transaction
from api.models import AccountingDay, ShiftSchedule

GRACE_PERIOD_MINUTES = 30

def has_direct_following_shift(schedule, active_schedules):
    """
    Checks if another active shift begins directly at or within 1 minute of this shift's end_time.
    If so, no 30-min handover grace period is required because the next shift takes over immediately.
    """
    target = schedule.end_time
    for other in active_schedules:
        if other.id == schedule.id:
            continue
        if other.start_time.hour == target.hour and other.start_time.minute == target.minute:
            return True
    return False

def get_effective_end_time(schedule, active_schedules):
    """
    Returns (effective_end_time, has_grace_period).
    """
    if has_direct_following_shift(schedule, active_schedules):
        return schedule.end_time, False

    dummy_date = datetime.date(2000, 1, 1)
    combined = datetime.datetime.combine(dummy_date, schedule.end_time)
    grace_extended = (combined + datetime.timedelta(minutes=GRACE_PERIOD_MINUTES)).time()
    return grace_extended, True

def get_schedule_window_for_dt(schedule, dt, active_schedules):
    """
    Given an aware datetime `dt` (in local timezone) and a `ShiftSchedule`, determine if `dt`
    falls within an active occurrence window of this schedule.
    Returns: (is_inside, window_start_dt, window_end_dt, in_grace_period)
    """
    effective_end_time, has_grace = get_effective_end_time(schedule, active_schedules)
    current_time = dt.time()
    tz = timezone.get_current_timezone()
    base_date = dt.date()

    if schedule.start_time < schedule.end_time:
        # Standard same-day shift (e.g. 08:00 to 14:00)
        window_start = timezone.make_aware(datetime.datetime.combine(base_date, schedule.start_time), tz)

        # Check if grace period wraps past midnight
        if effective_end_time < schedule.start_time:
            window_end = timezone.make_aware(datetime.datetime.combine(base_date + datetime.timedelta(days=1), effective_end_time), tz)
            scheduled_end = timezone.make_aware(datetime.datetime.combine(base_date, schedule.end_time), tz)
        else:
            window_end = timezone.make_aware(datetime.datetime.combine(base_date, effective_end_time), tz)
            scheduled_end = timezone.make_aware(datetime.datetime.combine(base_date, schedule.end_time), tz)

        if window_start <= dt < window_end:
            in_grace = dt >= scheduled_end if has_grace else False
            return True, window_start, window_end, in_grace

        # Early morning right after midnight check if yesterday's grace extends into today
        if effective_end_time < schedule.start_time:
            prev_date = base_date - datetime.timedelta(days=1)
            prev_start = timezone.make_aware(datetime.datetime.combine(prev_date, schedule.start_time), tz)
            prev_end = timezone.make_aware(datetime.datetime.combine(base_date, effective_end_time), tz)
            prev_sched_end = timezone.make_aware(datetime.datetime.combine(prev_date, schedule.end_time), tz)
            if prev_start <= dt < prev_end:
                in_grace = dt >= prev_sched_end if has_grace else False
                return True, prev_start, prev_end, in_grace

        return False, None, None, False

    else:
        # Midnight-crossing shift (e.g. 18:00 to 02:00)
        if current_time >= schedule.start_time:
            window_start = timezone.make_aware(datetime.datetime.combine(base_date, schedule.start_time), tz)
            window_end = timezone.make_aware(datetime.datetime.combine(base_date + datetime.timedelta(days=1), effective_end_time), tz)
            scheduled_end = timezone.make_aware(datetime.datetime.combine(base_date + datetime.timedelta(days=1), schedule.end_time), tz)
            if window_start <= dt < window_end:
                in_grace = dt >= scheduled_end if has_grace else False
                return True, window_start, window_end, in_grace
        else:
            prev_date = base_date - datetime.timedelta(days=1)
            window_start = timezone.make_aware(datetime.datetime.combine(prev_date, schedule.start_time), tz)
            window_end = timezone.make_aware(datetime.datetime.combine(base_date, effective_end_time), tz)
            scheduled_end = timezone.make_aware(datetime.datetime.combine(base_date, schedule.end_time), tz)
            if window_start <= dt < window_end:
                in_grace = dt >= scheduled_end if has_grace else False
                return True, window_start, window_end, in_grace

        return False, None, None, False

def determine_active_schedule(now_dt=None):
    """
    Evaluates active ShiftSchedules against local time.
    Returns (matching_schedule, in_grace, window_start, window_end).
    """
    if now_dt is None:
        now_dt = timezone.localtime(timezone.now())

    active_schedules = list(ShiftSchedule.objects.filter(is_active=True))

    for schedule in active_schedules:
        is_inside, win_start, win_end, in_grace = get_schedule_window_for_dt(schedule, now_dt, active_schedules)
        if is_inside:
            return schedule, in_grace, win_start, win_end

    return None, False, None, None

def close_expired_shifts(local_now=None):
    """
    Finds any active AccountingDay whose scheduled window or calendar cycle has passed,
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
            # Check the schedule occurrence window that opened this shift
            is_inside, win_start, win_end, _ = get_schedule_window_for_dt(shift.schedule, opened_local, active_schedules)
            if win_end and local_now >= win_end:
                should_close = True
                closing_time = min(win_end, local_now)
            elif not is_inside:
                should_close = True
        elif shift.shift_type == 'default':
            # Default shift closes if an automatic schedule is now active OR calendar date has passed
            matching_sched, _, _, _ = determine_active_schedule(local_now)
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

    # Step 1: Close any active shift whose window or date cycle has ended
    close_expired_shifts(local_now)

    # Step 2: Determine if current time falls within an automatic schedule window
    matching_sched, in_grace, win_start, win_end = determine_active_schedule(local_now)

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

        # Open brand new automatic shift for today's occurrence
        date_str = local_now.strftime('%d/%m')
        new_shift = AccountingDay.objects.create(
            name=f"{matching_sched.name} ({date_str})",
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
