import json
from datetime import timedelta
from decimal import Decimal
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone
from django.utils.dateparse import parse_date
from api.models import Category, Product, ProductVariant, InventoryItem, InventoryMapping, Kitchen, SaleItem, StockTransaction
from api.serializers.pos import (
    CategorySerializer, ProductSerializer, 
    ProductVariantSerializer, InventoryItemSerializer, 
    InventoryMappingSerializer, KitchenSerializer, StockTransactionSerializer
)
from api.permissions import IsCashierOrAdmin, IsSuperAdminUser, IsSuperAdminOrReadOnly, IsAdminUserRole
from api.services.drm_service import is_system_activated, TRIAL_MAX_PRODUCTS

class KitchenViewSet(viewsets.ModelViewSet):
    queryset = Kitchen.objects.all().order_by('name')
    serializer_class = KitchenSerializer

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsCashierOrAdmin()]
        return [IsSuperAdminUser()]

class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all().order_by('sort_order')
    serializer_class = CategorySerializer
    
    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsCashierOrAdmin()]
        return [IsSuperAdminUser()]

class ProductViewSet(viewsets.ModelViewSet):
    serializer_class = ProductSerializer

    def get_queryset(self):
        user = self.request.user if hasattr(self.request, 'user') else None
        is_admin = bool(user and (user.is_superuser or user.role in ['superadmin', 'admin', 'manager']))

        base_qs = Product.objects.all().select_related('category', 'kitchen').prefetch_related('variants', 'inventory_mappings').order_by('id')

        if not is_system_activated() and not is_admin:
            allowed_ids = list(base_qs.values_list('id', flat=True)[:TRIAL_MAX_PRODUCTS])
            return base_qs.filter(id__in=allowed_ids)

        return base_qs

    def get_permissions(self):
        if self.action in ['list', 'retrieve']:
            return [IsCashierOrAdmin()]
        if self.action == 'sales_report':
            return [IsAdminUserRole()]
        return [IsSuperAdminUser()]

    def create(self, request, *args, **kwargs):
        if not is_system_activated():
            if Product.objects.count() >= TRIAL_MAX_PRODUCTS:
                return Response(
                    {
                        "error": "license_required",
                        "message": f"Trial version is limited to {TRIAL_MAX_PRODUCTS} products. Please activate this computer."
                    },
                    status=status.HTTP_403_FORBIDDEN
                )
        return super().create(request, *args, **kwargs)

    @action(detail=True, methods=['get'])
    def sales_report(self, request, pk=None):
        product = self.get_object()

        start_date_str = request.query_params.get('start_date')
        end_date_str = request.query_params.get('end_date')

        end_date = parse_date(end_date_str) if end_date_str else timezone.localtime(timezone.now()).date()
        start_date = parse_date(start_date_str) if start_date_str else end_date - timedelta(days=30)
        end_date_inclusive = end_date + timedelta(days=1)

        sale_items = SaleItem.objects.filter(
            product=product,
            sale__created_at__gte=start_date,
            sale__created_at__lt=end_date_inclusive,
            sale__is_void=False
        )

        total_qty_sold = float(sale_items.aggregate(val=Sum('qty'))['val'] or 0)
        total_revenue = float(sale_items.aggregate(val=Sum('subtotal'))['val'] or 0)
        stock_consumed = float(sale_items.aggregate(val=Sum('stock_deducted'))['val'] or 0)
        orders_count = sale_items.values('sale').distinct().count()

        cost_price = float(product.cost_price or 0)
        total_cost = total_qty_sold * cost_price
        total_profit = total_revenue - total_cost

        variants_breakdown = []
        for variant in product.variants.all():
            v_items = sale_items.filter(variant=variant)
            v_qty = float(v_items.aggregate(val=Sum('qty'))['val'] or 0)
            v_rev = float(v_items.aggregate(val=Sum('subtotal'))['val'] or 0)
            variants_breakdown.append({
                'variant_id': variant.id,
                'variant_name': variant.variant_name,
                'variant_name_ti': variant.variant_name_ti,
                'unit_price': float(variant.variant_price),
                'quantity_sold': v_qty,
                'revenue': v_rev
            })

        base_items = sale_items.filter(variant__isnull=True)
        if base_items.exists():
            b_qty = float(base_items.aggregate(val=Sum('qty'))['val'] or 0)
            b_rev = float(base_items.aggregate(val=Sum('subtotal'))['val'] or 0)
            variants_breakdown.insert(0, {
                'variant_id': 0,
                'variant_name': 'Base / Standard',
                'variant_name_ti': 'መሰረታዊ',
                'unit_price': float(product.price),
                'quantity_sold': b_qty,
                'revenue': b_rev
            })

        recent_sales_qs = sale_items.select_related('sale', 'sale__user', 'sale__table', 'variant').order_by('-sale__created_at')[:30]
        recent_sales = [
            {
                'sale_id': item.sale.id,
                'created_at': item.sale.created_at,
                'server_username': item.sale.user.username if item.sale.user else 'System',
                'destination': f"Table {item.sale.table.name}" if item.sale.table else "Walk-in",
                'portion_name': item.variant.variant_name if item.variant else "Base",
                'qty': float(item.qty),
                'unit_price': float(item.unit_price),
                'subtotal': float(item.subtotal)
            }
            for item in recent_sales_qs
        ]

        current_stock = float(product.stock_quantity)
        threshold = float(product.low_stock_threshold)
        is_low_stock = current_stock <= threshold

        return Response({
            'product': {
                'id': product.id,
                'name': product.name,
                'name_ti': product.name_ti,
                'category_name': product.category.name if product.category else None,
                'kitchen_name': product.kitchen.name if product.kitchen else None,
                'price': float(product.price),
                'cost_price': cost_price,
                'stock_quantity': current_stock,
                'low_stock_threshold': threshold,
                'is_low_stock': is_low_stock,
                'shots_per_unit': float(product.shots_per_unit),
                'active': product.active
            },
            'date_range': {
                'start_date': str(start_date),
                'end_date': str(end_date)
            },
            'summary': {
                'current_stock': current_stock,
                'is_low_stock': is_low_stock,
                'total_quantity_sold': total_qty_sold,
                'total_revenue': total_revenue,
                'total_cost': total_cost,
                'total_profit': total_profit,
                'stock_consumed': stock_consumed,
                'orders_count': orders_count
            },
            'variant_breakdown': variants_breakdown,
            'recent_sales': recent_sales
        })

class ProductVariantViewSet(viewsets.ModelViewSet):
    queryset = ProductVariant.objects.all()
    serializer_class = ProductVariantSerializer
    permission_classes = [IsSuperAdminOrReadOnly]

class InventoryItemViewSet(viewsets.ModelViewSet):
    queryset = InventoryItem.objects.all().order_by('category', 'item_name')
    serializer_class = InventoryItemSerializer
    permission_classes = [IsSuperAdminOrReadOnly]

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def receive_stock(self, request, pk=None):
        """
        Receives an incoming batch of stock at a specific purchase price.
        Calculates and updates the Moving Weighted Average Cost (AVCO) so total
        inventory valuation remains mathematically accurate.
        """
        item = self.get_object()
        user = request.user

        try:
            incoming_qty = Decimal(str(request.data.get('quantity', '0')))
            purchase_price = Decimal(str(request.data.get('purchase_price', item.unit_cost)))
        except (ValueError, TypeError):
            return Response({"error": "Invalid quantity or purchase price."}, status=status.HTTP_400_BAD_REQUEST)

        if incoming_qty <= Decimal('0.0000'):
            return Response({"error": "Received quantity must be greater than zero."}, status=status.HTTP_400_BAD_REQUEST)

        current_qty = item.stock_quantity
        current_cost = item.unit_cost

        # Weighted Average Cost Calculation (AVCO)
        if current_qty > Decimal('0.0000'):
            total_current_val = current_qty * current_cost
            total_incoming_val = incoming_qty * purchase_price
            new_qty = current_qty + incoming_qty
            new_unit_cost = (total_current_val + total_incoming_val) / new_qty
        else:
            # If current stock is 0 (or negative), new unit cost simply becomes this purchase price
            new_qty = incoming_qty
            new_unit_cost = purchase_price

        # Update InventoryItem
        item.stock_quantity = new_qty
        item.unit_cost = round(new_unit_cost, 2)
        item.save()

        # Create audit transaction record
        note = request.data.get('note', '').strip() or "Stock Delivery / Purchase"
        transaction_record = StockTransaction.objects.create(
            inventory_item=item,
            user=user,
            transaction_type='purchase',
            quantity_change=incoming_qty,
            unit_price=purchase_price,
            total_cost=round(incoming_qty * purchase_price, 2),
            stock_after=new_qty,
            reason=note
        )

        return Response({
            "status": "success",
            "message": f"Successfully received {incoming_qty:g} {item.unit} of {item.item_name}.",
            "new_stock": float(new_qty),
            "new_unit_cost": float(item.unit_cost),
            "total_value": float(new_qty * item.unit_cost),
            "transaction_id": transaction_record.id
        })

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def adjust_stock(self, request, pk=None):
        """
        Logs a physical inventory adjustment or spillage/breakage count.
        Creates an auditable StockTransaction log and adjusts current stock.
        """
        item = self.get_object()
        user = request.user
        adj_type = request.data.get('type', 'adjustment')  # 'adjustment' | 'spillage'

        try:
            quantity_change = Decimal(str(request.data.get('quantity_change', '0')))
        except (ValueError, TypeError):
            return Response({"error": "Invalid quantity change value."}, status=status.HTTP_400_BAD_REQUEST)

        if quantity_change == Decimal('0.0000'):
            return Response({"error": "Quantity change cannot be zero."}, status=status.HTTP_400_BAD_REQUEST)

        reason = request.data.get('reason', '').strip() or ("Inventory Count Adjustment" if adj_type == 'adjustment' else "Spillage / Breakage")

        # Spillage/Wastage is always a deduction
        if adj_type == 'spillage' and quantity_change > Decimal('0.0000'):
            quantity_change = -quantity_change

        new_stock = item.stock_quantity + quantity_change
        item.stock_quantity = new_stock
        item.save()

        transaction_record = StockTransaction.objects.create(
            inventory_item=item,
            user=user,
            transaction_type=adj_type,
            quantity_change=quantity_change,
            unit_price=item.unit_cost,
            total_cost=round(abs(quantity_change) * item.unit_cost, 2),
            stock_after=new_stock,
            reason=reason
        )

        return Response({
            "status": "success",
            "message": f"Adjusted {item.item_name} by {quantity_change:g} {item.unit}.",
            "new_stock": float(new_stock),
            "transaction_id": transaction_record.id
        })

    @action(detail=True, methods=['get'])
    def transactions(self, request, pk=None):
        """Returns the full chronological audit history for a specific inventory item."""
        item = self.get_object()
        qs = item.transactions.all().order_by('-created_at')
        serializer = StockTransactionSerializer(qs, many=True)
        return Response(serializer.data)

class StockTransactionViewSet(viewsets.ReadOnlyModelViewSet):
    """Global stock transaction audit log for managerial reporting."""
    queryset = StockTransaction.objects.all().select_related('inventory_item', 'user').order_by('-created_at')
    serializer_class = StockTransactionSerializer
    permission_classes = [IsSuperAdminOrReadOnly]

class InventoryMappingViewSet(viewsets.ModelViewSet):
    queryset = InventoryMapping.objects.all().select_related('product', 'variant', 'inventory_item')
    serializer_class = InventoryMappingSerializer
    permission_classes = [IsSuperAdminOrReadOnly]
