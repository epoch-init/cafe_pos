from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
import sys
from api.models import Setting, Kitchen
from api.permissions import IsCashierOrAdmin
from api.services.printer_service import (
    send_raw_to_printer,
    build_test_slip_bytes,
    build_customer_receipt_bytes,
    build_kitchen_ticket_bytes,
    build_server_cashout_bytes,
    build_cashier_summary_bytes,
    build_thermal_z_report_bytes,
    detect_system_printers
)

class PrinterDetectView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        detected = detect_system_printers()
        return Response({
            "platform": sys.platform,
            "printers": detected,
            "count": len(detected)
        })

class PrinterTestPrintView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        target = request.data.get('target', '').strip()
        setting, _ = Setting.objects.get_or_create(id=1)

        effective_target = target or setting.printer_target
        if not effective_target:
            return Response(
                {"error": "No printer target configured. Please enter an IP address, CUPS printer name (e.g. POS-80), or USB URI."},
                status=status.HTTP_400_BAD_REQUEST
            )

        font_scale = int(request.data.get('font_scale') or setting.font_scale or 100)
        test_data = build_test_slip_bytes(
            venue_name=setting.venue_name,
            target=effective_target,
            font_scale=font_scale
        )

        success, message = send_raw_to_printer(effective_target, test_data)
        if success:
            return Response({"status": "success", "message": message, "target": effective_target})
        return Response({"error": message, "target": effective_target}, status=status.HTTP_502_BAD_GATEWAY)

class DirectReceiptPrintView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        printer_target = request.data.get('target') or setting.printer_target

        if not printer_target:
            return Response(
                {"error": "Front desk receipt printer is not configured in Settings."},
                status=status.HTTP_400_BAD_REQUEST
            )

        table_name = request.data.get('tableName') or request.data.get('table_name') or 'Walk-in'
        server_name = request.data.get('serverName') or request.user.username
        items = request.data.get('items') or []
        total = float(request.data.get('total') or 0.0)
        paid_amount = request.data.get('paidAmount')
        change_due = request.data.get('changeDue')
        payment_method = request.data.get('paymentMethod') or 'Cash'
        order_id = request.data.get('sale_id') or request.data.get('order_id')
        font_scale = int(request.data.get('font_scale') or setting.font_scale or 100)

        raw_bytes = build_customer_receipt_bytes(
            venue_name=setting.venue_name,
            table_name=table_name,
            server_name=server_name,
            items=items,
            total=total,
            paid_amount=float(paid_amount) if paid_amount is not None else None,
            change_due=float(change_due) if change_due is not None else None,
            payment_method=payment_method,
            order_id=order_id,
            footer_text=setting.footer_text,
            font_scale=font_scale
        )

        success, message = send_raw_to_printer(printer_target, raw_bytes)
        if success:
            return Response({"status": "success", "message": message})
        return Response({"error": message}, status=status.HTTP_502_BAD_GATEWAY)

class DirectKotPrintView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        raw_station = request.data.get('stationName')
        printer_target = request.data.get('target')
        table_name = request.data.get('tableName') or request.data.get('table_name') or ''

        if not printer_target and request.data.get('kitchen_id'):
            kitchen = Kitchen.objects.filter(id=request.data.get('kitchen_id')).first()
            if kitchen and kitchen.printer_target:
                printer_target = kitchen.printer_target
            if kitchen and not raw_station:
                raw_station = kitchen.name

        if not printer_target:
            printer_target = setting.printer_target

        if not printer_target:
            return Response(
                {"error": "No printer target configured for this station or in Settings."},
                status=status.HTTP_400_BAD_REQUEST
            )

        station_name = raw_station or setting.venue_name
        server_name = request.data.get('serverName') or request.user.username
        items = request.data.get('items') or []
        order_id = request.data.get('order_id')
        round_number = request.data.get('round_number') or request.data.get('roundNumber')
        print_prices = bool(setting.print_price_on_kot)
        font_scale = int(request.data.get('font_scale') or setting.font_scale or 100)

        raw_bytes = build_kitchen_ticket_bytes(
            venue_name=setting.venue_name,
            station_name=station_name,
            server_name=server_name,
            items=items,
            table_name=table_name,
            order_id=order_id,
            round_number=round_number,
            print_prices=print_prices,
            font_scale=font_scale
        )

        success, message = send_raw_to_printer(printer_target, raw_bytes)
        if success:
            return Response({"status": "success", "message": message})
        return Response({"error": message}, status=status.HTTP_502_BAD_GATEWAY)

class DirectThermalZReportPrintView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        printer_target = request.data.get('target') or setting.printer_target

        if not printer_target:
            return Response(
                {"error": "Receipt printer is not configured in Settings."},
                status=status.HTTP_400_BAD_REQUEST
            )

        z_data = request.data.get('zReportData')
        if not z_data:
            return Response({"error": "No Z-Report data provided."}, status=status.HTTP_400_BAD_REQUEST)

        font_scale = int(request.data.get('font_scale') or setting.font_scale or 100)
        raw_bytes = build_thermal_z_report_bytes(
            venue_name=setting.venue_name,
            z_data=z_data,
            printed_by=request.user.username,
            font_scale=font_scale
        )

        success, message = send_raw_to_printer(printer_target, raw_bytes)
        if success:
            return Response({"status": "success", "message": message})
        return Response({"error": message}, status=status.HTTP_502_BAD_GATEWAY)

class DirectCashoutPrintView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        printer_target = request.data.get('target') or setting.printer_target

        if not printer_target:
            return Response(
                {"error": "Front desk receipt printer is not configured in Settings."},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = request.user
        shift_id = request.data.get('shift_id') or 1
        shift_name = request.data.get('shift_name') or 'Current Shift'
        summary = request.data.get('summary') or {}
        items_sold = request.data.get('items_sold') or []
        font_scale = int(request.data.get('font_scale') or setting.font_scale or 100)

        order_count = int(summary.get('order_count') or 0)
        total_sales = float(summary.get('total_sales') or 0.0)

        raw_bytes = build_server_cashout_bytes(
            venue_name=setting.venue_name,
            server_name=user.username,
            server_role=user.role,
            shift_id=shift_id,
            shift_name=shift_name,
            order_count=order_count,
            total_sales=total_sales,
            items_sold=items_sold,
            font_scale=font_scale
        )

        success, message = send_raw_to_printer(printer_target, raw_bytes)
        if success:
            return Response({"status": "success", "message": message})
        return Response({"error": message}, status=status.HTTP_502_BAD_GATEWAY)

class DirectCashierSummaryPrintView(APIView):
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        printer_target = request.data.get('target') or setting.printer_target

        if not printer_target:
            return Response(
                {"error": "Front desk receipt printer is not configured in Settings."},
                status=status.HTTP_400_BAD_REQUEST
            )

        shift_id = request.data.get('shift_id') or 1
        shift_name = request.data.get('shift_name') or 'Current Shift'
        totals = request.data.get('totals') or {}
        employees = request.data.get('employees') or []
        font_scale = int(request.data.get('font_scale') or setting.font_scale or 100)

        raw_bytes = build_cashier_summary_bytes(
            venue_name=setting.venue_name,
            shift_id=shift_id,
            shift_name=shift_name,
            totals=totals,
            employees=employees,
            font_scale=font_scale
        )

        success, message = send_raw_to_printer(printer_target, raw_bytes)
        if success:
            return Response({"status": "success", "message": message})
        return Response({"error": message}, status=status.HTTP_502_BAD_GATEWAY)
