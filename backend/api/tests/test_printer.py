import pytest
from unittest.mock import patch, MagicMock
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Setting
from api.services.printer_service import (
    build_customer_receipt_bytes,
    build_kitchen_ticket_bytes,
    build_thermal_z_report_bytes,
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

    def test_thermal_z_report_bytes_orders_items_alphabetically(self):
        """
        Verifies that thermal Z-report groups multiple variants of the same product
        alphabetically and formats voids without any styling.
        """
        z_data = {
            'shift_id': 5,
            'shift_name': 'Evening Shift',
            'opened_at': '2026-12-21T18:00:00Z',
            'financials': {
                'gross_sales': 1200.0,
                'voids': 150.0,
                'net_sales': 1050.0,
                'expected_drawer': 950.0,
                'expenses': 100.0
            },
            'items_sold': [
                {'name': 'Heineken Beer', 'quantity': 5, 'unit_price': 80.0, 'total_price': 400.0},
                {'name': 'Asmara Gin (Single Shot)', 'quantity': 10, 'unit_price': 30.0, 'total_price': 300.0},
                {'name': 'Asmara Gin (Full Bottle)', 'quantity': 1, 'unit_price': 700.0, 'total_price': 700.0},
            ],
            'voided_orders': [
                {'id': 102, 'amount': 150.0, 'server': 'dan', 'reason': 'Customer left before meal'}
            ]
        }

        raw = build_thermal_z_report_bytes("Zemen Lounge", z_data, printed_by="admin")

        assert b"Z-REPORT (SHIFT FINANCIAL AUDIT)" in raw
        assert b"EXPECTED DRAWER CASH:" in raw
        assert b"950.00 Nfk" in raw
        assert b"Asmara Gin (Full Bottle)" in raw
        assert b"Asmara Gin (Single Shot)" in raw
        assert b"Heineken Beer" in raw

        # Verify alphabetical sequence: Gin (Full Bottle) -> Gin (Single Shot) -> Heineken
        pos_full = raw.find(b"Asmara Gin (Full Bottle)")
        pos_single = raw.find(b"Asmara Gin (Single Shot)")
        pos_heineken = raw.find(b"Heineken Beer")
        assert pos_full < pos_single < pos_heineken

        assert b"Order #102 (@dan)" in raw
        assert b"-150.00 Nfk" in raw
        assert raw.endswith(b"\n\n\n\n\x1dV\x00")

    def test_kitchen_ticket_bytes_omits_table_and_walkin_names(self):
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
        assert b"TABLE 7" not in raw
        assert b"WALK-IN" not in raw
        assert b"Asmara Gin (Single Shot)" in raw
        assert b"100.00 Nfk" in raw
        assert b"ROUND TOTAL:" in raw
        assert raw.endswith(b"\n\n\n\n\x1dV\x00")

    def test_direct_print_zreport_api(self, client, admin_user):
        Setting.objects.all().delete()
        Setting.objects.create(venue_name='Zemen Lounge', printer_target='POS-80')

        client.force_authenticate(user=admin_user)
        payload = {
            'zReportData': {
                'shift_id': 1,
                'shift_name': 'Day Shift',
                'financials': {'gross_sales': 100, 'voids': 0, 'net_sales': 100, 'expected_drawer': 100},
                'items_sold': [{'name': 'Beer', 'quantity': 2, 'unit_price': 50, 'total_price': 100}],
                'voided_orders': []
            }
        }
        with patch('subprocess.run') as mock_subproc:
            mock_subproc.return_value = MagicMock(returncode=0, stderr=b'')
            res = client.post('/api/printers/print-zreport/', payload, format='json')
            assert res.status_code == 200
            assert res.data['status'] == 'success'
