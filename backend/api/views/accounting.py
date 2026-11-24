from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from django.db import transaction
from api.models import AccountingDay, Expense, ShiftSchedule
from api.serializers.accounting import AccountingDaySerializer, ExpenseSerializer, ShiftScheduleSerializer
from api.permissions import IsAdminUserRole, IsCashierOrAdmin
from api.services.shift_service import get_current_active_shift, determine_active_schedule

class ShiftScheduleViewSet(viewsets.ModelViewSet):
    queryset = ShiftSchedule.objects.all().order_by('start_time')
    serializer_class = ShiftScheduleSerializer
    permission_classes = [IsAdminUserRole]

    def perform_create(self, serializer):
        instance = serializer.save()
        # Immediately re-evaluate shift state
        get_current_active_shift(auto_rotate=True)

    def perform_update(self, serializer):
        instance = serializer.save()
        get_current_active_shift(auto_rotate=True)

    def perform_destroy(self, instance):
        instance.delete()
        get_current_active_shift(auto_rotate=True)

class AccountingDayViewSet(viewsets.ModelViewSet):
    queryset = AccountingDay.objects.all().order_by('-datetime_opened')
    serializer_class = AccountingDaySerializer
    permission_classes = [IsAdminUserRole]

    @action(detail=False, methods=['get'])
    def current_shift(self, request):
        """Returns the currently active shift (auto-rotating if schedule dictates)."""
        current = get_current_active_shift(auto_rotate=True)
        local_now = timezone.localtime(timezone.now())
        sched, in_grace = determine_active_schedule(local_now)

        if not current:
            return Response({'active_shift': None, 'in_grace_period': False})

        serializer = self.get_serializer(current)
        return Response({
            'active_shift': serializer.data,
            'in_grace_period': in_grace,
            'is_automated': ShiftSchedule.objects.filter(is_active=True).exists()
        })

    @action(detail=False, methods=['post'])
    def check_shift(self, request):
        """Heartbeat check endpoint called periodically by frontend (<2ms execution)."""
        current = get_current_active_shift(auto_rotate=True)
        local_now = timezone.localtime(timezone.now())
        sched, in_grace = determine_active_schedule(local_now)

        serializer = self.get_serializer(current) if current else None
        return Response({
            'status': 'ok',
            'active_shift': serializer.data if serializer else None,
            'in_grace_period': in_grace
        })

    @action(detail=False, methods=['post'])
    @transaction.atomic
    def close_active_day(self, request):
        active_day = AccountingDay.objects.filter(active_status=True).last()
        if not active_day:
            return Response({'error': 'No active accounting day found.'}, status=status.HTTP_400_BAD_REQUEST)
            
        # Close current day
        active_day.active_status = False
        active_day.datetime_closed = timezone.now()
        active_day.save()
        
        # Open next shift via automated engine or manual default
        new_day = get_current_active_shift(auto_rotate=True)
        if not new_day:
            new_day = AccountingDay.objects.create(name='General Shift', shift_type='manual', active_status=True)
        
        return Response({
            'status': 'success',
            'closed_day_id': active_day.id,
            'new_active_day_id': new_day.id,
            'new_shift_name': new_day.name
        })

class ExpenseViewSet(viewsets.ModelViewSet):
    queryset = Expense.objects.all().select_related('created_by')
    serializer_class = ExpenseSerializer
    permission_classes = [IsAdminUserRole]

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)
