import pytest
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Product, Setting, AccountingDay
from api.services.drm_service import (
    get_machine_fingerprint,
    compute_activation_signature,
    compute_device_signature,
    verify_and_activate,
    is_system_activated,
    get_or_create_setting
)

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def superadmin():
    user = User.objects.create_superuser(username='super_boss', password='password123', pin='9999')
    user.role = 'superadmin'
    user.save()
    return user

@pytest.fixture
def waiter():
    user = User.objects.create_user(username='waiter_dan', role='waitstaff', pin='1234')
    return user

@pytest.fixture
def active_shift():
    return AccountingDay.objects.create(name='Day Shift', active_status=True)

@pytest.mark.django_db
class TestDRMSuite:

    def test_machine_fingerprint_format(self):
        mid = get_machine_fingerprint()
        assert mid.startswith("ZMN-")
        parts = mid.split("-")
        assert len(parts) == 4

    def test_trial_limits_enforced_at_five_products(self, client, superadmin):
        Setting.objects.all().update(is_activated=False)
        client.force_authenticate(user=superadmin)

        for i in range(5):
            res = client.post('/api/products/', {'name': f'Beer {i}', 'price': '50.00'}, format='json')
            assert res.status_code == 201

        res_sixth = client.post('/api/products/', {'name': 'Beer 6', 'price': '50.00'}, format='json')
        assert res_sixth.status_code == 403
        assert res_sixth.data['error'] == 'license_required'

    def test_trial_limits_enforced_at_two_variants(self, client, superadmin):
        Setting.objects.all().update(is_activated=False)
        client.force_authenticate(user=superadmin)

        payload = {
            'name': 'Whiskey Bottle',
            'price': '800.00',
            'variants': [
                {'variant_name': 'Single', 'variant_price': '40.00'},
                {'variant_name': 'Double', 'variant_price': '80.00'},
                {'variant_name': 'Full Bottle', 'variant_price': '800.00'},
            ]
        }
        res = client.post('/api/products/', payload, format='json')
        assert res.status_code == 400
        assert 'Trial version is limited to 2 portions' in str(res.data)

    def test_activation_binds_to_hardware_and_unlocks(self, client, superadmin):
        setting = get_or_create_setting()
        setting.is_activated = False
        setting.activation_nonce = 'N7X9K2P4'
        setting.save()

        mid = get_machine_fingerprint()
        valid_key = compute_activation_signature(mid, 'N7X9K2P4')

        client.force_authenticate(user=superadmin)
        res_act = client.post('/api/drm/activate/', {'activation_key': valid_key}, format='json')
        assert res_act.status_code == 200
        assert res_act.data['status'] == 'success'

        setting.refresh_from_db()
        assert setting.is_activated is True
        assert setting.device_signature is not None
        assert is_system_activated() is True

    def test_copied_database_to_another_machine_fails_activation_signature(self, monkeypatch):
        """
        Anti-Cloning Test:
        Machine A activates the system.
        If db.sqlite3 is copied to Machine B (different hardware fingerprint),
        Machine B's is_system_activated() evaluates strictly to FALSE!
        """
        setting = get_or_create_setting()
        machine_a_id = "ZMN-AAAA-1111-2222"
        license_key = "1234-5678-90AB-CDEF"

        # Machine A writes signature
        setting.is_activated = True
        setting.license_key = license_key
        setting.device_signature = compute_device_signature(machine_a_id, license_key)
        setting.save()

        # On Machine A: matches
        monkeypatch.setenv("ZEMEN_DRM_MACHINE_ID", machine_a_id)
        assert is_system_activated() is True

        # Database copied to Machine B: hardware fingerprint changes
        machine_b_id = "ZMN-BBBB-9999-8888"
        monkeypatch.setenv("ZEMEN_DRM_MACHINE_ID", machine_b_id)
        assert is_system_activated() is False

    def test_unactivated_machine_hides_preloaded_products_from_pos(self, client, waiter, monkeypatch):
        """
        If a database with 10 preloaded products is copied to Machine B,
        the waitstaff POS view strictly caps visible items to the first 5!
        """
        Product.objects.all().delete()
        for i in range(10):
            Product.objects.create(name=f"Drink {i}", price=50.00, active=True)

        # Force unlicensed Machine B
        monkeypatch.setenv("ZEMEN_DRM_MACHINE_ID", "ZMN-PIRATE-PC-01")
        Setting.objects.all().update(is_activated=False)

        client.force_authenticate(user=waiter)
        res = client.get('/api/products/')
        assert res.status_code == 200
        # Exactly 5 items visible in POS
        assert len(res.data) == 5

    def test_unactivated_machine_blocks_checkout_for_products_beyond_trial(self, client, waiter, active_shift, monkeypatch):
        """
        Even if direct API checkout is attempted on product #7 on Machine B,
        the checkout engine rejects it with 403 License Required!
        """
        Product.objects.all().delete()
        products = [Product.objects.create(name=f"Drink {i}", price=50.00, active=True) for i in range(8)]

        monkeypatch.setenv("ZEMEN_DRM_MACHINE_ID", "ZMN-PIRATE-PC-01")
        Setting.objects.all().update(is_activated=False)

        client.force_authenticate(user=waiter)
        
        # Product #7 (index 6, which is beyond the first 5 items)
        payload = {
            "items": [{"product_id": products[6].id, "name": "Drink 6", "receipt_name": "Drink 6", "qty": "1.00", "price": "50.00"}],
            "table_id": None,
            "payment_method": "cash"
        }
        res = client.post('/api/pos/checkout/', payload, format='json')
        assert res.status_code == 403
        assert res.data['error'] == 'license_required'
