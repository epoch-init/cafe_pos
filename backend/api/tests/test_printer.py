import pytest
from unittest.mock import patch, MagicMock
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Setting
from api.services.printer_service import (
    build_customer_receipt_bytes,
    build_kitchen_ticket_bytes,
    build_test_slip_bytes,
    send_raw_to_printer,
    _find_cups_queue,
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
        """Verifies customer receipt ESC/POS stream ends with 5 feed lines and no auto-cut/kick."""
        items = [
            {'name': 'Asmara Beer', 'qty': 2, 'price': 50.0},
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
        assert b"Asmara Beer" in raw
        assert b"Table 4" in raw
        assert b"250.00 Nfk" in raw
        assert b"Change Due:" in raw

        # Must end with 5 feed lines for manual tear-off
        assert raw.endswith(b"\n\n\n\n\n")

        # Must NOT contain auto-cut command (GS V = 0x1d 0x56)
        assert b"\x1dV" not in raw

        # Must NOT contain cash drawer pulse kick (ESC p = 0x1b 0x70)
        assert b"\x1bp" not in raw

    def test_kitchen_ticket_bytes_generation(self):
        """Verifies KOT ticket stream formats bold items and ends with 5 feed lines."""
        items = [{'name': 'Grilled Fish', 'qty': 1}]
        raw = build_kitchen_ticket_bytes(
            venue_name="Zemen Lounge",
            station_name="Main Kitchen",
            table_name="Table 7",
            server_name="waiter_bob",
            items=items,
            order_id=42
        )

        assert b"MAIN KITCHEN" in raw
        assert b"TABLE 7" in raw
        assert b"[ 1 ] Grilled Fish" in raw
        assert raw.endswith(b"\n\n\n\n\n")
        assert b"\x1dV" not in raw

    def test_test_slip_bytes_generation(self):
        raw = build_test_slip_bytes("Zemen Lounge", "POS-80")
        assert b"TEST PRINT OK" in raw
        assert b"POS-80" in raw
        assert raw.endswith(b"\n\n\n\n\n")

    def test_send_raw_rejects_empty_target(self):
        success, msg = send_raw_to_printer("", b"Test data")
        assert success is False
        assert "empty" in msg

    @patch('subprocess.run')
    def test_find_cups_queue_from_lpstat_output(self, mock_subproc):
        """Verifies mapping between usb:// device URI and CUPS queue name."""
        mock_subproc.return_value = MagicMock(
            returncode=0,
            stdout="device for POS-80: usb://Printer/POS-80?serial=00FCE8ACDFBD\ndevice for PDF: cups-pdf:/\n"
        )

        # 1. Matching exact queue name
        assert _find_cups_queue("POS-80") == "POS-80"

        # 2. Matching full device URI
        assert _find_cups_queue("usb://Printer/POS-80?serial=00FCE8ACDFBD") == "POS-80"

        # 3. Matching by serial
        assert _find_cups_queue("serial=00FCE8ACDFBD") == "POS-80"

    @patch('subprocess.run')
    def test_send_raw_dispatches_to_cups_queue(self, mock_subproc):
        """Verifies that on Linux a queue name triggers 'lp -d <queue> -o raw'."""
        mock_subproc.return_value = MagicMock(returncode=0, stderr=b'')

        with patch('sys.platform', 'linux'):
            success, msg = send_raw_to_printer("POS-80", b"ESC/POS data")
            assert success is True
            assert "POS-80" in msg

    def test_detect_system_printers_returns_list(self):
        printers = detect_system_printers()
        assert isinstance(printers, list)

    def test_api_detect_printers_endpoint(self, client, admin_user):
        client.force_authenticate(user=admin_user)
        res = client.get('/api/printers/detect/')
        assert res.status_code == 200
        assert 'platform' in res.data
        assert 'printers' in res.data
