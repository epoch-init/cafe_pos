from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Sum, Q
from django.db.models.functions import Length
from django.contrib.auth import get_user_model
from django.utils import timezone
from django.utils.dateparse import parse_date
from datetime import timedelta
from decimal import Decimal
from api.models import Table, TableOrder, Sale, SaleItem, Product, Log, Setting, AccountingDay
from api.serializers.tables import TableSerializer
from api.permissions import IsCashierOrAdmin, IsSuperAdminUser
from api.services.inventory_service import restore_inventory_for_sale_item
from api.services.printer_service import (
    build_customer_receipt_bytes,
    dispatch_print_in_background
)
from api.utils import get_canonical_english_name

User = get_user_model()

class TableViewSet(viewsets.ModelViewSet):
    serializer_class = TableSerializer

    def get_queryset(self):
        return Table.objects.all().annotate(name_len=Length('name')).order_by('name_len', 'name')

    def get_permissions(self):
        if self.action in ['create', 'destroy', 'toggle_assignment_mode', 'assign_staff']:
            return [IsSuperAdminUser()]
        return [IsCashierOrAdmin()]

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['request'] = self.request
        return context

    @action(detail=False, methods=['post'])
    def toggle_assignment_mode(self, request):
        setting = Setting.objects.first()
        if not setting:
            setting = Setting.objects.create(id=1)
        enabled = request.data.get('enabled')
        if enabled is not None:
            setting.manual_table_assignment = bool(enabled)
        else:
            setting.manual_table_assignment = not setting.manual_table_assignment
        setting.save(update_fields=['manual_table_assignment'])
        return Response({
            "status": "success",
            "manual_table_assignment": setting.manual_table_assignment
        })

    @action(detail=True, methods=['post'])
    def assign_staff(self, request, pk=None):
        table = self.get_object()
        staff_id = request.data.get('staff_id')
        if staff_id:
            try:
                staff_user = User.objects.get(id=staff_id, is_active_user=True)
                table.assigned_staff = staff_user
            except User.DoesNotExist:
                return Response({"error": "Staff member not found."}, status=status.HTTP_404_NOT_FOUND)
        else:
            table.assigned_staff = None
        table.save(update_fields=['assigned_staff'])
        return Response({
            "status": "success",
            "table_id": table.id,
            "assigned_staff_id": table.assigned_staff_id,
            "assigned_staff_username": table.assigned_staff.username if table.assigned_staff else None
        })

    @action(detail=True, methods=['get'])
    def orders_summary(self, request, pk=None):
        table = self.get_object()
        open_orders = table.orders.filter(is_open=True).select_related('user', 'sale').order_by('opened_at')
        
        rounds = []
        for idx, order in enumerate(open_orders):
            items_list = []
            if order.sale:
                round_num = order.round_number or (idx + 1)
                round_items = order.sale.items.filter(round_number=round_num).select_related('product', 'variant')
                if not round_items.exists():
                    round_items = order.sale.items.all() if len(open_orders) == 1 else []

                for item in round_items:
                    eng_name = get_canonical_english_name(item)
                    items_list.append({
                        "id": item.id,
                        "product_name": eng_name,
                        "qty": float(item.qty),
                        "unit_price": float(item.unit_price),
                        "subtotal": float(item.subtotal),
                    })
            rounds.append({
                "order_id": order.sale_id or table.active_order_id,
                "round_id": order.id,
                "round_number": order.round_number or (idx + 1),
                "sale_id": order.sale_id or table.active_order_id,
                "server": order.user.username if order.user else (table.opener_user.username if table.opener_user else "Staff"),
                "opened_at": order.opened_at,
                "total": float(order.total),
                "items": items_list
            })

        return Response({
            "table_id": table.id,
            "table_name": table.name,
            "status": table.status,
            "order_id": table.active_order_id,
            "running_total": float(table.running_total),
            "opener_username": table.opener_user.username if table.opener_user else "Staff",
            "assigned_staff_id": table.assigned_staff_id,
            "assigned_staff_username": table.assigned_staff.username if table.assigned_staff else None,
            "rounds_count": len(rounds),
            "rounds": rounds
        })

    @action(detail=True, methods=['get'])
    def history(self, request, pk=None):
        table = self.get_object()

        shift_id = request.query_params.get('shift_id')
        start_date_str = request.query_params.get('start_date')
        end_date_str = request.query_params.get('end_date')

        all_shifts = AccountingDay.objects.all().order_by('-datetime_opened')
        shifts_data = [
            {
                "id": s.id,
                "name": s.name,
                "shift_type": s.shift_type,
                "datetime_opened": s.datetime_opened,
                "datetime_closed": s.datetime_closed,
                "active_status": s.active_status,
            }
            for s in all_shifts[:60]
        ]

        selected_shift = None
        filter_mode = "shift"

        if shift_id and shift_id not in ('all', ''):
            try:
                selected_shift = AccountingDay.objects.get(id=shift_id)
            except (AccountingDay.DoesNotExist, ValueError):
                selected_shift = None

        if not selected_shift and not start_date_str and not end_date_str and shift_id != 'all':
            selected_shift = all_shifts.filter(active_status=True).first() or all_shifts.first()

        if selected_shift:
            table_sales = Sale.objects.filter(
                table=table,
                accounting_day=selected_shift
            ).select_related('user').prefetch_related('items__product', 'items__variant').order_by('-created_at')

            date_range_info = {
                "start_date": str(selected_shift.datetime_opened.date()),
                "end_date": str((selected_shift.datetime_closed or timezone.now()).date())
            }
        else:
            filter_mode = "date_range"
            end_date = parse_date(end_date_str) if end_date_str else timezone.localtime(timezone.now()).date()
            start_date = parse_date(start_date_str) if start_date_str else end_date - timedelta(days=30)
            end_date_inclusive = end_date + timedelta(days=1)

            table_sales = Sale.objects.filter(
                table=table,
                created_at__gte=start_date,
                created_at__lt=end_date_inclusive
            ).select_related('user').prefetch_related('items__product', 'items__variant').order_by('-created_at')

            date_range_info = {
                "start_date": str(start_date),
                "end_date": str(end_date)
            }

        completed_sales = table_sales.filter(is_void=False)
        voided_sales = table_sales.filter(is_void=True)

        total_revenue = float(completed_sales.aggregate(val=Sum('total'))['val'] or 0)
        total_orders = completed_sales.count()
        avg_ticket = round(total_revenue / total_orders, 2) if total_orders > 0 else 0.0
        void_count = voided_sales.count()
        void_amount = float(voided_sales.aggregate(val=Sum('total'))['val'] or 0)

        items_qs = SaleItem.objects.filter(sale__in=completed_sales).select_related('product', 'variant')
        items_map = {}
        for item in items_qs:
            eng_name = get_canonical_english_name(item)
            if eng_name not in items_map:
                items_map[eng_name] = {'name': eng_name, 'qty': 0.0, 'revenue': 0.0}
            items_map[eng_name]['qty'] += float(item.qty)
            items_map[eng_name]['revenue'] += float(item.subtotal)

        top_items = sorted(items_map.values(), key=lambda x: x['qty'], reverse=True)[:15]

        server_map = {}
        for sale in completed_sales:
            username = sale.user.username if sale.user else "Staff"
            if username not in server_map:
                server_map[username] = {'username': username, 'orders': 0, 'revenue': 0.0}
            server_map[username]['orders'] += 1
            server_map[username]['revenue'] += float(sale.total)

        server_activity = sorted(server_map.values(), key=lambda x: x['revenue'], reverse=True)

        orders_list = []
        for s in table_sales:
            items_data = [
                {
                    "name": get_canonical_english_name(it),
                    "qty": float(it.qty),
                    "unit_price": float(it.unit_price),
                    "subtotal": float(it.subtotal)
                }
                for it in s.items.all()
            ]
            orders_list.append({
                "id": s.id,
                "created_at": s.created_at,
                "server_username": s.user.username if s.user else "Staff",
                "payment_method": s.payment_method,
                "total": float(s.total),
                "is_paid": s.is_paid,
                "is_void": s.is_void,
                "void_reason": s.void_reason,
                "items": items_data
            })

        return Response({
            "table": {
                "id": table.id,
                "name": table.name,
                "status": table.status,
                "running_total": float(table.running_total),
                "opener_username": table.opener_user.username if table.opener_user else None,
                "assigned_staff_id": table.assigned_staff_id,
                "assigned_staff_username": table.assigned_staff.username if table.assigned_staff else None,
            },
            "shifts": shifts_data,
            "selected_shift": {
                "id": selected_shift.id,
                "name": selected_shift.name,
                "shift_type": selected_shift.shift_type,
                "datetime_opened": selected_shift.datetime_opened,
                "datetime_closed": selected_shift.datetime_closed,
                "active_status": selected_shift.active_status,
            } if selected_shift else None,
            "filter_mode": filter_mode,
            "date_range": date_range_info,
            "summary": {
                "total_revenue": total_revenue,
                "total_orders": total_orders,
                "avg_ticket": avg_ticket,
                "void_count": void_count,
                "void_amount": void_amount,
                "currently_occupied": table.status == 'occupied',
                "active_running_total": float(table.running_total),
            },
            "top_items": top_items,
            "server_activity": server_activity,
            "orders": orders_list
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def void_tab(self, request, pk=None):
        table = self.get_object()
        user = request.user
        reason = request.data.get('reason', '').strip() or "Table Tab Cancelled / Guest Left"

        if table.status == 'free':
            return Response({"error": "Table is already free."}, status=status.HTTP_400_BAD_REQUEST)

        is_authorized = (user.is_superuser or user.role in ['superadmin', 'manager'])
        if not is_authorized:
            return Response(
                {"error": "Permission Denied: Only a Superadmin or Manager can void open tabs."},
                status=status.HTTP_403_FORBIDDEN
            )

        open_orders = table.orders.filter(is_open=True)
        sale_ids = [order.sale_id for order in open_orders if order.sale_id]
        
        open_sales = Sale.objects.filter(
            Q(id__in=sale_ids) | Q(table=table, is_paid=False),
            is_void=False
        ).distinct()

        for sale in open_sales:
            for item in sale.items.all():
                restore_inventory_for_sale_item(item)

            sale.is_void = True
            sale.void_reason = reason
            sale.voided_by = user
            sale.voided_at = timezone.now()
            sale.save()

            Log.objects.create(
                user=user,
                action=f"VOID_TABLE_{table.name}_SALE_{sale.id}",
                meta=f"Table {table.name} order #{sale.id} ({sale.total} Nfk) voided by @{user.username}. Reason: {reason}."
            )

        open_orders.update(is_open=False)

        table.status = 'free'
        table.running_total = Decimal('0.00')
        table.opener_user = None
        table.active_order_id = None
        table.save()

        return Response({
            "status": "success",
            "message": f"Table {table.name} tab voided and freed.",
            "table_id": table.id
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def transfer_table(self, request, pk=None):
        table = self.get_object()
        user = request.user

        if table.status != 'occupied':
            return Response({"error": "Only occupied tables can be transferred."}, status=status.HTTP_400_BAD_REQUEST)

        is_authorized = (
            user.is_superuser or
            user.role in ['superadmin', 'manager'] or
            table.opener_user_id == user.id
        )
        if not is_authorized:
            return Response(
                {"error": "Permission Denied: Only the assigned waiter, Manager, or Superadmin can transfer this table."},
                status=status.HTTP_403_FORBIDDEN
            )

        target_user_id = request.data.get('target_user_id')
        if not target_user_id:
            return Response({"error": "target_user_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            target_user = User.objects.get(id=target_user_id, is_active_user=True, is_active=True)
        except User.DoesNotExist:
            return Response({"error": "Target staff member not found or inactive."}, status=status.HTTP_404_NOT_FOUND)

        prev_opener_name = table.opener_user.username if table.opener_user else "Unassigned"
        table.opener_user = target_user
        table.save()

        table.orders.filter(is_open=True).update(user=target_user)

        return Response({
            "status": "success",
            "message": f"Table {table.name} successfully transferred from {prev_opener_name} to {target_user.username}.",
            "new_opener": target_user.username,
            "new_opener_id": target_user.id
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def free_table(self, request, pk=None):
        table = self.get_object()
        user = request.user

        if table.status == 'free':
            return Response({"error": "Table is already free."}, status=status.HTTP_400_BAD_REQUEST)

        if user.role == 'admin' and not user.is_superuser:
            return Response(
                {"error": "Permission Denied: Administrators can only inspect active table items without closing or freeing tabs."},
                status=status.HTTP_403_FORBIDDEN
            )

        is_authorized = (
            user.is_superuser or
            user.role in ['superadmin', 'manager', 'cashier'] or
            table.opener_user_id == user.id or
            table.assigned_staff_id == user.id
        )
        if not is_authorized:
            return Response(
                {"error": "Permission Denied: Only the assigned server, Cashier, or Manager can free this table."},
                status=status.HTTP_403_FORBIDDEN
            )

        should_print_receipt = bool(request.data.get('print_receipt', False))
        payment_method = request.data.get('payment_method', 'cash')
        paid_amount = Decimal(str(request.data.get('paid_amount', table.running_total)))

        open_orders = table.orders.filter(is_open=True)
        order_id = table.active_order_id
        sale_ids = [order.sale_id for order in open_orders if order.sale_id]
        if order_id and order_id not in sale_ids:
            sale_ids.append(order_id)

        sale_items = SaleItem.objects.filter(sale_id__in=sale_ids).select_related('product', 'variant')

        items_map = {}
        for item in sale_items:
            eng_name = get_canonical_english_name(item)
            u_price = float(item.unit_price)
            key = (eng_name, u_price)
            if key not in items_map:
                items_map[key] = {
                    'name': eng_name,
                    'receipt_name': eng_name,
                    'qty': 0.0,
                    'unit_price': u_price,
                    'price': u_price,
                    'subtotal': 0.0
                }
            items_map[key]['qty'] += float(item.qty)
            items_map[key]['subtotal'] += float(item.subtotal)

        items_list = sorted(items_map.values(), key=lambda x: x['name'])

        total_amount = float(table.running_total)
        opener_name = table.opener_user.username if table.opener_user else user.username

        for order in open_orders:
            if order.sale:
                order.sale.is_paid = True
                order.sale.payment_method = payment_method
                order.sale.paid_amount = order.sale.total
                order.sale.save()
            order.is_open = False
            order.save()

        # Reset table
        table.status = 'free'
        table.running_total = Decimal('0.00')
        table.opener_user = None
        table.active_order_id = None
        table.save()

        printed = False
        setting = Setting.objects.first()

        if should_print_receipt and setting and setting.printer_target:
            receipt_bytes = build_customer_receipt_bytes(
                venue_name=setting.venue_name,
                table_name=f"Table {table.name}",
                server_name=opener_name,
                items=items_list,
                total=total_amount,
                paid_amount=float(paid_amount),
                change_due=max(0.0, float(paid_amount) - total_amount),
                payment_method=payment_method,
                order_id=order_id,
                footer_text=setting.footer_text
            )
            dispatch_print_in_background(setting.printer_target, receipt_bytes)
            printed = True

        return Response({
            "status": "success",
            "message": f"Table {table.name} has been freed" + (" and receipt printed." if printed else "."),
            "table_name": f"Table {table.name}",
            "order_id": order_id,
            "server": opener_name,
            "final_total": total_amount,
            "total": total_amount,
            "payment_method": payment_method,
            "paid_amount": float(paid_amount),
            "change_amount": max(0.0, float(paid_amount) - total_amount),
            "printed": printed,
            "items": items_list
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def settle_payment(self, request, pk=None):
        return self.free_table(request, pk)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def close_table(self, request, pk=None):
        return self.free_table(request, pk)
