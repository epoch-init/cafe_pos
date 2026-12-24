from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Sum, Q
from django.db.models.functions import Length
from django.contrib.auth import get_user_model
from django.utils import timezone
from decimal import Decimal
from api.models import Table, TableOrder, Sale, SaleItem, Product, Log, Setting
from api.serializers.tables import TableSerializer
from api.permissions import IsCashierOrAdmin, IsSuperAdminUser
from api.services.inventory_service import restore_inventory_for_sale_item
from api.services.printer_service import (
    build_customer_receipt_bytes,
    dispatch_print_in_background
)

User = get_user_model()

class TableViewSet(viewsets.ModelViewSet):
    serializer_class = TableSerializer

    def get_queryset(self):
        """
        Orders tables in natural numeric ascending sequence:
        1, 2, 3 ... 9, 10, 11 (preventing '10' from appearing next to '1').
        """
        return Table.objects.all().annotate(name_len=Length('name')).order_by('name_len', 'name')

    def get_permissions(self):
        if self.action in ['create', 'destroy']:
            return [IsSuperAdminUser()]
        return [IsCashierOrAdmin()]

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['request'] = self.request
        return context

    @action(detail=True, methods=['get'])
    def orders_summary(self, request, pk=None):
        """
        Read-only inspection endpoint: returns all orders and itemized lines
        served at this table during the current active seating.
        Always returns canonical English product names.
        """
        table = self.get_object()
        open_orders = table.orders.filter(is_open=True).select_related('user', 'sale').order_by('opened_at')
        
        rounds = []
        for order in open_orders:
            items_list = []
            if order.sale:
                for item in order.sale.items.select_related('product', 'variant'):
                    eng_name = f"{item.product.name} ({item.variant.variant_name})" if (item.product and item.variant) else (item.product.name if item.product else item.product_name)
                    items_list.append({
                        "id": item.id,
                        "product_name": eng_name,
                        "qty": float(item.qty),
                        "unit_price": float(item.unit_price),
                        "subtotal": float(item.subtotal),
                    })
            rounds.append({
                "order_id": order.id,
                "sale_id": order.sale_id,
                "server": order.user.username if order.user else (table.opener_user.username if table.opener_user else "Staff"),
                "opened_at": order.opened_at,
                "total": float(order.total),
                "items": items_list
            })

        return Response({
            "table_id": table.id,
            "table_name": table.name,
            "status": table.status,
            "running_total": float(table.running_total),
            "opener_username": table.opener_user.username if table.opener_user else "Staff",
            "rounds_count": len(rounds),
            "rounds": rounds
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def void_tab(self, request, pk=None):
        table = self.get_object()
        user = request.user
        reason = request.data.get('reason', '').strip() or "Table Tab Cancelled / Guest Left"

        if table.status == 'free':
            return Response({"error": "Table is already free."}, status=status.HTTP_400_BAD_REQUEST)

        # Restricted to Superadmin and Manager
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

        # Admins are strictly read-only on active table operations
        if user.role == 'admin' and not user.is_superuser:
            return Response(
                {"error": "Permission Denied: Administrators can only inspect active table items without closing or freeing tabs."},
                status=status.HTTP_403_FORBIDDEN
            )

        is_authorized = (
            user.is_superuser or
            user.role in ['superadmin', 'manager', 'cashier'] or
            table.opener_user_id == user.id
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
        sale_ids = [order.sale_id for order in open_orders if order.sale_id]
        sale_items = SaleItem.objects.filter(sale_id__in=sale_ids).select_related('product', 'variant')

        # Aggregate items strictly by canonical English names so identical items are never duplicated on receipts
        items_map = {}
        for item in sale_items:
            eng_name = f"{item.product.name} ({item.variant.variant_name})" if (item.product and item.variant) else (item.product.name if item.product else item.product_name)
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
                footer_text=setting.footer_text
            )
            dispatch_print_in_background(setting.printer_target, receipt_bytes)
            printed = True

        return Response({
            "status": "success",
            "message": f"Table {table.name} has been freed" + (" and receipt printed." if printed else "."),
            "table_name": f"Table {table.name}",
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
