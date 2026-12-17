from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
import sys
from api.models import Setting
from api.permissions import IsCashierOrAdmin
from api.services.printer_service import (
    send_raw_to_printer,
    build_test_slip_bytes,
    build_customer_receipt_bytes,
    detect_system_printers
)

class PrinterDetectView(APIView):
    """
    Scans the operating system (Ubuntu CUPS queues & USB URIs, or Windows Spooler)
    and returns detected printers for 1-click configuration.
    """
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        detected = detect_system_printers()
        return Response({
            "platform": sys.platform,
            "printers": detected,
            "count": len(detected)
        })

class PrinterTestPrintView(APIView):
    """
    Diagnostic endpoint allowing managers/cashiers to print a test slip
    to verify hardware connectivity with the Nigachi NC-TP300.
    """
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

        test_data = build_test_slip_bytes(
            venue_name=setting.venue_name,
            target=effective_target
        )

        success, message = send_raw_to_printer(effective_target, test_data)
        if success:
            return Response({"status": "success", "message": message, "target": effective_target})
        return Response({"error": message, "target": effective_target}, status=status.HTTP_502_BAD_GATEWAY)

class DirectReceiptPrintView(APIView):
    """
    Receives receipt details from checkout/settlement and sends formatted
    ESC/POS bytes directly to the front-desk Nigachi thermal printer.
    """
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        printer_target = request.data.get('target') or setting.printer_target

        if not printer_target:
            return Response(
                {"error": "Front desk receipt printer is not configured in Settings."},
                status=status.HTTP_400_BAD_REQUEST
            )

        table_name = request.data.get('tableName') or 'Walk-in'
        server_name = request.data.get('serverName') or request.user.username
        items = request.data.get('items') or []
        total = float(request.data.get('total') or 0.0)
        paid_amount = request.data.get('paidAmount')
        change_due = request.data.get('changeDue')
        payment_method = request.data.get('paymentMethod') or 'Cash'
        order_id = request.data.get('sale_id')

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
            footer_text=setting.footer_text
        )

        success, message = send_raw_to_printer(printer_target, raw_bytes)
        if success:
            return Response({"status": "success", "message": message})
        return Response({"error": message}, status=status.HTTP_502_BAD_GATEWAY)
