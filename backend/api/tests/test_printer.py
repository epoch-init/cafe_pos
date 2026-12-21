import pytest
from unittest.mock import patch, MagicMock
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Setting
from api.services.printer_service import (
    build_customer_receipt_bytes,
    build_kitchen_ticket_bytes,
    build_server_cashout_bytes,
    build_cashier_summary_bytes,
    build_test_slip_bytes,
    send_raw_to_printer,
    _find_cups_queue,
    _resolve_windows_printer_name,
    detect_system_printers
)

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def admin_user():
    user = User.objects.create_superuser(username='super_boss', password='password123', pin='9999')
    user.role = 'superadmin'
    user.save()
    return user

@pytest.mark.django_db
class TestPrinterSuite:

    def test_customer_receipt_bytes_generation(self):
        """Verifies customer receipt ESC/POS stream excludes Hospitality Terminal, prints English ASCII, and auto-cuts."""
        items = [
            {'name': 'Asmara Gin', 'variant': 'Single Shot', 'qty': 2, 'price': 50.0},
            {'name': 'Burger', 'qty': 1, 'price': 150.0}
        ]
        raw = build_customer_receipt_bytes(
            venue_name="Zemen Lounge",
            table_name="Table 4",
            server_name="waiter_sam",
            items=items,
            total=250.0,
            paid_amount=300.0,
            change_due=50.0,
            payment_method="Cash",
            footer_text="Thank you!"
        )

        assert b"ZEMEN LOUNGE" in raw
        assert b"Asmara Gin (Single Shot)" in raw
        assert b"Table 4" in raw
        assert b"250.00 Nfk" in raw
        assert b"Change Due:" in raw
        assert b"HOSPITALITY TERMINAL" not in raw
        assert raw.endswith(b"\n\n\n\n\x1dV\x00")
        assert b"\x1bp" not in raw

    def test_kitchen_ticket_bytes_omits_table_and_walkin_names(self):
        """Verifies KOT ticket stream formats prominent ORDER #, items with prices, and omits table/walkin text."""
        items = [{'name': 'Asmara Gin', 'variant': 'Single Shot', 'qty': 2, 'price': 50.0}]
        raw = build_kitchen_ticket_bytes(
            venue_name="Zemen Lounge",
            station_name="Main Kitchen",
            server_name="waiter_bob",
            items=items,
            table_name="Table 7",
            order_id=104,
            print_prices=True
        )

        assert b"MAIN KITCHEN" in raw
        assert b"#104" in raw
        # Table name and Walk-In must be omitted from KOT header
        assert b"TABLE 7" not in raw
        assert b"WALK-IN" not in raw
        assert b"Asmara Gin (Single Shot)" in raw
        assert b"100.00 Nfk" in raw
        assert b"ROUND TOTAL:" in raw
        assert raw.endswith(b"\n\n\n\n\x1dV\x00")

    def test_kitchen_ticket_defaults_general_prep_to_venue_name(self):
        """Verifies that 'General Prep' defaults to the venue name."""
        items = [{'name': 'Beer', 'qty': 1, 'price': 50.0}]
        raw = build_kitchen_ticket_bytes(
            venue_name="Massawa Lounge",
            station_name="General Prep",
            server_name="waiter_sam",
            items=items,
            order_id=12
        )
        assert b"MASSAWA LOUNGE (KOT)" in raw
        assert b"GENERAL PREP" not in raw

    def test_server_cashout_bytes_generation(self):
        raw = build_server_cashout_bytes(
            venue_name="Zemen Lounge",
            server_name="waiter_sam",
            server_role="waitstaff",
            shift_id=3,
            shift_name="Evening Shift",
            order_count=12,
            total_sales=1250.0,
            items_sold=[{'name': 'Draft Beer', 'quantity': 10, 'total_price': 500.0}]
        )
        assert b"SERVER CASH-OUT REPORT" in raw
        assert b"@waiter_sam" in raw
        assert b"1250.00 Nfk" in raw
        assert raw.endswith(b"\n\n\n\n\x1dV\x00")

    def test_cashier_summary_bytes_generation(self):
        raw = build_cashier_summary_bytes(
            venue_name="Zemen Lounge",
            shift_id=3,
            shift_name="Evening Shift",
            totals={'total_cash': 3200.0, 'total_card': 500.0, 'total_transfer': 0.0, 'orders_count': 25},
            employees=[{'username': 'sam', 'orders_count': 10, 'cash_total': 1500.0}]
        )
        assert b"CASHIER SHIFT DRAWER AUDIT" in raw
        assert b"3200.00 Nfk" in raw
        assert raw.endswith(b"\n\n\n\n\x1dV\x00")

    def test_test_slip_bytes_generation(self):
        raw = build_test_slip_bytes("Zemen Lounge", "POS-80")
        assert b"TEST PRINT OK" in raw
        assert b"POS-80" in raw
        assert b"Auto-Cut:   Enabled (GS V 0)" in raw
        assert raw.endswith(b"\n\n\n\n\x1dV\x00")

    def test_send_raw_rejects_empty_target(self):
        success, msg = send_raw_to_printer("", b"Test data")
        assert success is False
        assert "empty" in msg

    @patch('api.services.printer_service._get_windows_installed_printers')
    @patch('api.services.printer_service._get_windows_default_printer')
    def test_resolve_windows_printer_name_fuzzy(self, mock_def, mock_inst):
        mock_def.return_value = "POS-80 Series"
        mock_inst.return_value = ["POS-80 Series", "Microsoft Print to PDF"]

        assert _resolve_windows_printer_name("default") == "POS-80 Series"
        assert _resolve_windows_printer_name("pos-80") == "POS-80 Series"
        assert _resolve_windows_printer_name("POS 80") == "POS-80 Series"

    @patch('api.services.printer_service._send_windows_spooler')
    def test_windows_dispatch_routes_to_spooler(self, mock_spooler):
        mock_spooler.return_value = (True, "Printed via Windows Spooler")
        with patch('sys.platform', 'win32'):
            success, msg = send_raw_to_printer("POS-80", b"ESC/POS data")
            assert success is True
            mock_spooler.assert_called_once_with("POS-80", b"ESC/POS data")

    @patch('subprocess.run')
    def test_find_cups_queue_from_lpstat_output(self, mock_subproc):
        mock_subproc.return_value = MagicMock(
            returncode=0,
            stdout="device for POS-80: usb://Printer/POS-80?serial=00FCE8ACDFBD\ndevice for PDF: cups-pdf:/\n"
        )
        assert _find_cups_queue("POS-80") == "POS-80"
        assert _find_cups_queue("usb://Printer/POS-80?serial=00FCE8ACDFBD") == "POS-80"
        assert _find_cups_queue("serial=00FCE8ACDFBD") == "POS-80"

    @patch('subprocess.run')
    def test_direct_print_kot_api(self, mock_subproc, client, admin_user):
        mock_subproc.return_value = MagicMock(returncode=0, stderr=b'')
        Setting.objects.all().delete()
        Setting.objects.create(venue_name='Zemen Lounge', printer_target='POS-80', print_price_on_kot=True)

        client.force_authenticate(user=admin_user)
        payload = {
            'stationName': 'Bar',
            'serverName': 'admin',
            'order_id': 55,
            'items': [{'name': 'Beer', 'qty': 2, 'price': 50.0}]
        }
        res = client.post('/api/printers/print-kot/', payload, format='json')
        assert res.status_code == 200
        assert res.data['status'] == 'success'
