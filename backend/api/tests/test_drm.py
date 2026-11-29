import pytest
import os
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Product, Setting
from api.services.drm_service import (
    get_machine_fingerprint,
    compute_activation_signature,
    verify_and_activate,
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

@pytest.mark.django_db
class TestDRMSuite:

    def test_machine_fingerprint_format(self):
        """Fingerprint produces formatted ZMN-XXXX-XXXX-XXXX token."""
        mid = get_machine_fingerprint()
        assert mid.startswith("ZMN-")
        parts = mid.split("-")
        assert len(parts) == 4

    def test_trial_limits_enforced_at_five_products(self, client, superadmin):
        """Unlicensed software caps product creation at 5."""
        Setting.objects.all().update(is_activated=False)
        client.force_authenticate(user=superadmin)

        # Create 5 products in trial mode
        for i in range(5):
            res = client.post('/api/products/', {'name': f'Beer {i}', 'price': '50.00'}, format='json')
            assert res.status_code == 201

        # Attempt to create 6th product
        res_sixth = client.post('/api/products/', {'name': 'Beer 6', 'price': '50.00'}, format='json')
        assert res_sixth.status_code == 403
        assert res_sixth.data['error'] == 'license_required'

    def test_trial_limits_enforced_at_two_variants(self, client, superadmin):
        """Unlicensed software caps portion variants at 2 per product."""
        Setting.objects.all().update(is_activated=False)
        client.force_authenticate(user=superadmin)

        # 3 variants should be rejected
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

    def test_activation_with_valid_key_and_nonce_unlocks_unlimited_products(self, client, superadmin):
        """Valid HMAC key generated for the exact machine and nonce activates permanently."""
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
        assert setting.activation_nonce is None  # Nonce consumed

        # Now unrestricted: can create 6th, 7th products without error
        for i in range(6):
            res = client.post('/api/products/', {'name': f'Unrestricted Beer {i}', 'price': '50.00'}, format='json')
            assert res.status_code == 201

    def test_activation_fails_with_invalid_key_or_wrong_nonce(self, client, superadmin):
        """Activation is rejected if signature does not match current machine and nonce."""
        setting = get_or_create_setting()
        setting.is_activated = False
        setting.activation_nonce = 'ABC12345'
        setting.save()

        client.force_authenticate(user=superadmin)
        res_bad = client.post('/api/drm/activate/', {'activation_key': '0000-0000-0000-0000'}, format='json')
        assert res_bad.status_code == 400
        assert 'Invalid activation key' in res_bad.data['error']
