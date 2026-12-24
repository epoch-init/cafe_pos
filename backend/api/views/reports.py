from rest_framework.views import APIView
from rest_framework.response import Response
from django.db.models import Sum, Count, F, Q, Avg
from django.db.models.functions import TruncDate, ExtractHour
from django.utils.dateparse import parse_date
from datetime import timedelta
from django.utils import timezone
from api.models import Sale, SaleItem, AccountingDay, Expense, User
from api.permissions import IsAdminUserRole

class ReportDashboardView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        end_date_str = request.query_params.get('end_date')
        start_date_str = request.query_params.get('start_date')
        
        local_now = timezone.localtime(timezone.now())
        today_date = local_now.date()
        today_start = timezone.make_aware(datetime_combine(today_date, 0, 0, 0), timezone.get_current_timezone())
        today_end = today_start + timedelta(days=1)

        today_completed_sales = Sale.objects.filter(
            created_at__gte=today_start,
            created_at__lt=today_end,
            is_void=False,
            is_paid=True
        )
        todays_sales_revenue = today_completed_sales.aggregate(val=Sum('paid_amount'))['val'] or 0

        end_date = parse_date(end_date_str) if end_date_str else today_date
        start_date = parse_date(start_date_str) if start_date_str else end_date - timedelta(days=30)
        end_date_inclusive = end_date + timedelta(days=1)

        sales_qs = Sale.objects.filter(created_at__gte=start_date, created_at__lt=end_date_inclusive)
        completed_sales = sales_qs.filter(is_void=False)
        voided_sales = sales_qs.filter(is_void=True)

        total_revenue = completed_sales.aggregate(val=Sum('paid_amount'))['val'] or 0
        total_orders = completed_sales.count()
        total_voided = voided_sales.aggregate(val=Sum('paid_amount'))['val'] or 0

        sales_trend = (
            completed_sales.annotate(date=TruncDate('created_at'))
            .values('date')
            .annotate(revenue=Sum('paid_amount'), orders=Count('id'))
            .order_by('date')
        )
        trend_data = [{"date": e['date'].strftime('%b %d'), "revenue": float(e['revenue']), "orders": e['orders']} for e in sales_trend]

        # Aggregate top products using canonical English product and variant names
        top_products_qs = (
            SaleItem.objects.filter(sale__in=completed_sales)
            .select_related('product', 'variant')
        )
        prod_map = {}
        for item in top_products_qs:
            eng_name = f"{item.product.name} ({item.variant.variant_name})" if (item.product and item.variant) else (item.product.name if item.product else item.product_name)
            if eng_name not in prod_map:
                prod_map[eng_name] = {'name': eng_name, 'qty': 0.0, 'revenue': 0.0}
            prod_map[eng_name]['qty'] += float(item.qty)
            prod_map[eng_name]['revenue'] += float(item.subtotal)

        product_data = sorted(prod_map.values(), key=lambda x: x['qty'], reverse=True)[:10]

        hourly_data = (
            completed_sales.annotate(hour=ExtractHour('created_at'))
            .values('hour')
            .annotate(orders=Count('id'))
            .order_by('hour')
        )
        hours = [{"hour": f"{e['hour']}:00", "orders": e['orders']} for e in hourly_data]

        return Response({
            "summary": {
                "revenue": float(total_revenue),
                "orders": total_orders,
                "voided": float(total_voided),
                "todays_sales": float(todays_sales_revenue)
            },
            "trend": trend_data,
            "top_products": product_data,
            "hourly": hours
        })

def datetime_combine(date_obj, hour=0, minute=0, second=0):
    import datetime
    return datetime.datetime.combine(date_obj, datetime.time(hour, minute, second))

class ZReportView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request, shift_id):
        try:
            shift = AccountingDay.objects.get(id=shift_id)
        except AccountingDay.DoesNotExist:
            return Response({"error": "Shift not found"}, status=404)

        all_sales = Sale.objects.filter(accounting_day=shift)
        all_expenses = Expense.objects.filter(accounting_day=shift, voided=False)

        staff_ids = all_sales.exclude(user__isnull=True).values_list('user_id', flat=True).distinct()
        employees_list = []
        if staff_ids:
            users_qs = User.objects.filter(id__in=staff_ids)
            for u in users_qs:
                u_sales = all_sales.filter(user=u, is_void=False)
                revenue = u_sales.aggregate(val=Sum('total'))['val'] or 0
                employees_list.append({
                    'id': u.id,
                    'username': u.username,
                    'role': u.role,
                    'orders_count': u_sales.count(),
                    'total_sales': float(revenue)
                })
        employees_list.sort(key=lambda x: x['total_sales'], reverse=True)

        user_id = request.query_params.get('user_id')
        selected_user = None
        sales = all_sales
        expenses = all_expenses

        if user_id:
            try:
                selected_user = User.objects.get(id=user_id)
                sales = sales.filter(user=selected_user)
                expenses = expenses.filter(created_by=selected_user)
            except User.DoesNotExist:
                return Response({"error": "Employee not found"}, status=404)

        gross_sales = sales.aggregate(val=Sum('total'))['val'] or 0
        voids = sales.filter(is_void=True).aggregate(val=Sum('total'))['val'] or 0
        net_sales = gross_sales - voids
        total_expenses = expenses.aggregate(val=Sum('amount'))['val'] or 0
        expected_drawer = net_sales - total_expenses

        completed_sales = sales.filter(is_void=False)

        # Group items strictly alphabetically by canonical English product name
        # This prevents duplicate product entries caused by ordering under different localization choices
        items_qs = (
            SaleItem.objects.filter(sale__in=completed_sales)
            .select_related('product', 'variant')
        )
        items_map = {}
        for item in items_qs:
            if item.product:
                eng_name = f"{item.product.name} ({item.variant.variant_name})" if item.variant else item.product.name
            else:
                eng_name = item.product_name

            u_price = float(item.unit_price)
            key = (eng_name, u_price)
            if key not in items_map:
                items_map[key] = {
                    "name": eng_name,
                    "unit_price": u_price,
                    "quantity": 0.0,
                    "total_price": 0.0
                }
            items_map[key]["quantity"] += float(item.qty)
            items_map[key]["total_price"] += float(item.subtotal)

        items_sold = sorted(items_map.values(), key=lambda x: (x['name'].lower(), x['unit_price']))

        categories = (
            SaleItem.objects.filter(sale__in=completed_sales)
            .values(cat_name=F('product__category__name'))
            .annotate(revenue=Sum('subtotal'))
            .order_by('-revenue')
        )
        cat_breakdown = [{"name": c['cat_name'] or "Services/Other", "revenue": float(c['revenue'])} for c in categories]

        voided_sales_qs = sales.filter(is_void=True).select_related('user', 'table', 'voided_by').order_by('-created_at')
        voided_orders_list = [
            {
                "id": v.id,
                "created_at": v.created_at,
                "server": v.user.username if v.user else "Unknown",
                "destination": f"Table {v.table.name}" if v.table else "Walk-in",
                "amount": float(v.total),
                "reason": v.void_reason or "Unspecified Reason",
                "voided_by": v.voided_by.username if v.voided_by else "Self",
                "voided_at": v.voided_at
            }
            for v in voided_sales_qs
        ]

        return Response({
            "shift_id": shift.id,
            "shift_name": shift.name,
            "shift_type": shift.shift_type,
            "opened_at": shift.datetime_opened,
            "closed_at": shift.datetime_closed,
            "is_active": shift.active_status,
            "employee": {
                "id": selected_user.id,
                "username": selected_user.username,
                "role": selected_user.role
            } if selected_user else None,
            "employees": employees_list,
            "financials": {
                "gross_sales": float(gross_sales),
                "voids": float(voids),
                "net_sales": float(net_sales),
                "expenses": float(total_expenses),
                "expected_drawer": float(expected_drawer)
            },
            "items_sold": items_sold,
            "category_breakdown": cat_breakdown,
            "voided_orders": voided_orders_list
        })

class BottleEquivalentView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        end_date_str = request.query_params.get('end_date')
        start_date_str = request.query_params.get('start_date')
        
        end_date = parse_date(end_date_str) if end_date_str else timezone.now().date()
        start_date = parse_date(start_date_str) if start_date_str else end_date - timedelta(days=7)
        end_date_inclusive = end_date + timedelta(days=1)

        equivalents = (
            SaleItem.objects.filter(
                sale__created_at__gte=start_date, 
                sale__created_at__lt=end_date_inclusive, 
                sale__is_void=False,
                product__isnull=False 
            )
            .values('product__id', 'product__name') 
            .annotate(
                total_revenue=Sum('subtotal'),
                bottles_consumed=Sum('stock_deducted')
            )
            .order_by('-bottles_consumed')
        )

        data = [{
            "product": e['product__name'],
            "bottles_consumed": float(e['bottles_consumed']),
            "revenue": float(e['total_revenue'])
        } for e in equivalents if e['bottles_consumed'] > 0]

        return Response(data)

class StaffPerformanceView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        end_date_str = request.query_params.get('end_date')
        start_date_str = request.query_params.get('start_date')
        
        end_date = parse_date(end_date_str) if end_date_str else timezone.now().date()
        start_date = parse_date(start_date_str) if start_date_str else end_date - timedelta(days=30)
        end_date_inclusive = end_date + timedelta(days=1)

        sales = Sale.objects.filter(created_at__gte=start_date, created_at__lt=end_date_inclusive)

        performance = (
            User.objects.filter(sale__in=sales).distinct()
            .annotate(
                total_orders=Count('sale', filter=Q(sale__is_void=False)),
                total_revenue=Sum('sale__paid_amount', filter=Q(sale__is_void=False)),
                void_count=Count('sale', filter=Q(sale__is_void=True)),
                void_amount=Sum('sale__paid_amount', filter=Q(sale__is_void=True))
            )
        )

        data = []
        for p in performance:
            rev = float(p.total_revenue or 0)
            orders = p.total_orders or 0
            data.append({
                "username": p.username,
                "orders": orders,
                "revenue": rev,
                "avg_ticket": rev / orders if orders > 0 else 0,
                "void_count": p.void_count or 0,
                "void_amount": float(p.void_amount or 0)
            })

        return Response(sorted(data, key=lambda x: x['revenue'], reverse=True))
