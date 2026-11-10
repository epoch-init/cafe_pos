from rest_framework.views import APIView
from rest_framework.response import Response
from django.db.models import Sum, Count, F
from django.db.models.functions import TruncDate
from django.utils.dateparse import parse_date
from datetime import timedelta
from django.utils import timezone
from api.models import Sale, SaleItem
from api.permissions import IsAdminUserRole

class ReportDashboardView(APIView):
    permission_classes = [IsAdminUserRole]

    def get(self, request):
        # Default to the last 30 days if no dates are provided
        end_date_str = request.query_params.get('end_date')
        start_date_str = request.query_params.get('start_date')

        if end_date_str:
            end_date = parse_date(end_date_str)
        else:
            end_date = timezone.now().date()

        if start_date_str:
            start_date = parse_date(start_date_str)
        else:
            start_date = end_date - timedelta(days=30)

        # Ensure end_date covers the whole day
        end_date_inclusive = end_date + timedelta(days=1)

        # 1. Base Querysets
        sales_qs = Sale.objects.filter(created_at__gte=start_date, created_at__lt=end_date_inclusive)
        completed_sales = sales_qs.filter(is_void=False)
        voided_sales = sales_qs.filter(is_void=True)

        # 2. Summary Stats
        total_revenue = completed_sales.aggregate(Sum('paid_amount'))['paid_amount__sum'] or 0
        total_orders = completed_sales.count()
        total_voided = voided_sales.aggregate(Sum('paid_amount'))['paid_amount__sum'] or 0

        # 3. Sales Trend (Line Chart) - Group by Date
        sales_trend = (
            completed_sales
            .annotate(date=TruncDate('created_at'))
            .values('date')
            .annotate(revenue=Sum('paid_amount'), orders=Count('id'))
            .order_by('date')
        )
        
        # Format dates for JSON
        trend_data = [
            {
                "date": entry['date'].strftime('%b %d') if entry['date'] else 'Unknown',
                "revenue": float(entry['revenue']),
                "orders": entry['orders']
            } for entry in sales_trend
        ]

        # 4. Top Products (Bar/Pie Chart)
        top_products = (
            SaleItem.objects
            .filter(sale__in=completed_sales)
            .values('product_name')
            .annotate(total_qty=Sum('qty'), total_revenue=Sum('subtotal'))
            .order_by('-total_qty')[:10] # Top 10
        )

        product_data = [
            {
                "name": entry['product_name'],
                "qty": float(entry['total_qty']),
                "revenue": float(entry['total_revenue'])
            } for entry in top_products
        ]

        return Response({
            "summary": {
                "revenue": float(total_revenue),
                "orders": total_orders,
                "voided": float(total_voided),
            },
            "trend": trend_data,
            "top_products": product_data
        })
