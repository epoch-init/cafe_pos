import datetime
from django.utils import timezone
from django.db import transaction
from api.models import AccountingDay, ShiftSchedule

GRACE_PERIOD_MINUTES = 30

def is_time_between(start_time, end_time, check_time):
    """
    Evaluates whether check_time falls within [start_time, end_time).
    Properly handles schedules spanning across midnight (e.g. 18:00 to 02:00).
    """
    if start_time < end_time:
        return start_time <= check_time < end_time
    else:  # Spans midnight
        return check_time >= start_time or check_time < end_time

def has_direct_following_shift(schedule, active_schedules):
    """
    Checks if another active shift begins directly at or within 1 minute of this shift's end_time.
    If so, no 30-min handover grace period is required because the next shift takes over immediately.
    """
    target = schedule.end_time
    for other in active_schedules:
        if other.id == schedule.id:
            continue
        # If start_time matches end_time
        if other.start_time.hour == target.hour and other.start_time.minute == target.minute:
            return True
    return False

def get_effective_end_time(schedule, active_schedules):
    """
    Returns (effective_end_time, has_grace_period).
    If there is no direct following shift, extends by GRACE_PERIOD_MINUTES.
    """
    if has_direct_following_shift(schedule, active_schedules):
        return schedule.end_time, False

    dummy_date = datetime.date(2000, 1, 1)
    combined = datetime.datetime.combine(dummy_date, schedule.end_time)
    grace_extended = (combined + datetime.timedelta(minutes=GRACE_PERIOD_MINUTES)).time()
    return grace_extended, True

def determine_active_schedule(now_dt=None):
    """
    Evaluates active ShiftSchedules against local time.
    Returns (matching_schedule, in_grace_period).
    """
    if now_dt is None:
        now_dt = timezone.localtime(timezone.now())

    now_time = now_dt.time()
    active_schedules = list(ShiftSchedule.objects.filter(is_active=True))

    if not active_schedules:
        return None, False

    for schedule in active_schedules:
        effective_end, has_grace = get_effective_end_time(schedule, active_schedules)
        if is_time_between(schedule.start_time, effective_end, now_time):
            in_grace = False
            if has_grace:
                # Check if we are past normal end_time but within grace period
                if not is_time_between(schedule.start_time, schedule.end_time, now_time):
                    in_grace = True
            return schedule, in_grace

    return None, False

@transaction.atomic
def get_current_active_shift(auto_rotate=True):
    """
    Main entry point. Highly efficient (0-RAM) evaluation engine.
    Ensures the current active AccountingDay matches the schedule or Default Shift.
    """
    now = timezone.now()
    local_now = timezone.localtime(now)
    
    # Check if any automatic shifts are configured in the system
    has_any_schedules = ShiftSchedule.objects.filter(is_active=True).exists()

    active_shift = AccountingDay.objects.select_for_update().filter(active_status=True).last()

    if not has_any_schedules:
        # If no automatic schedules exist, maintain traditional manual shift behaviour
        return active_shift

    if not auto_rotate:
        return active_shift

    matching_sched, in_grace = determine_active_schedule(local_now)

    if matching_sched:
        # We are inside an automatic shift window
        if active_shift and active_shift.shift_type == 'automatic' and active_shift.schedule_id == matching_sched.id:
            return active_shift

        # Close currently active shift if it belongs to a different schedule or default
        if active_shift:
            active_shift.active_status = False
            active_shift.datetime_closed = now
            active_shift.save()

        # Open new automatic shift
        new_shift = AccountingDay.objects.create(
            name=matching_sched.name,
            shift_type='automatic',
            schedule=matching_sched,
            datetime_opened=now,
            active_status=True
        )
        return new_shift
    else:
        # Outside all automatic shifts -> Route into the Default Shift
        if active_shift and active_shift.shift_type == 'default':
            return active_shift

        # Close expired automatic shift
        if active_shift:
            active_shift.active_status = False
            active_shift.datetime_closed = now
            active_shift.save()

        # Open Default Shift for off-hours
        default_shift = AccountingDay.objects.create(
            name="Default Shift (Off-Hours)",
            shift_type='default',
            schedule=None,
            datetime_opened=now,
            active_status=True
        )
        return default_shift
