import pytest
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def users_fixture():
    admin = User.objects.create_superuser(username='admin_boss', password='password123', pin='9999')
    admin.role = 'admin'
    admin.is_active_user = True
    admin.save()

    bartender = User.objects.create_user(username='bartender_bob', password='password123', pin='1234')
    bartender.role = 'bartender'
    bartender.is_active_user = True
    bartender.save()

    disabled_staff = User.objects.create_user(username='inactive_ian', password='password123', pin='0000')
    disabled_staff.role = 'server'
    disabled_staff.is_active_user = False
    disabled_staff.save()

    return {'admin': admin, 'bartender': bartender, 'disabled': disabled_staff}

@pytest.mark.django_db
class TestAuthSuite:

    def test_public_user_list(self, client, users_fixture):
        """Public endpoint should return only active staff for login cards."""
        res = client.get('/api/auth/public-users/')
        assert res.status_code == 200
        usernames = [u['username'] for u in res.data]
        assert 'admin_boss' in usernames
        assert 'bartender_bob' in usernames
        assert 'inactive_ian' not in usernames

    def test_pin_login_success(self, client, users_fixture):
        """Valid user ID + PIN returns valid JWT tokens."""
        bartender = users_fixture['bartender']
        payload = {'user_id': bartender.id, 'pin': '1234'}
        res = client.post('/api/auth/pin-login/', payload, format='json')
        assert res.status_code == 200
        assert 'access' in res.data
        assert 'refresh' in res.data

    def test_pin_login_invalid_pin(self, client, users_fixture):
        """Invalid PIN returns 401."""
        bartender = users_fixture['bartender']
        payload = {'user_id': bartender.id, 'pin': '9999'}
        res = client.post('/api/auth/pin-login/', payload, format='json')
        assert res.status_code == 401
        assert res.data['error'] == 'Invalid PIN'

    def test_pin_login_inactive_user(self, client, users_fixture):
        """Disabled user cannot log in even with correct PIN."""
        disabled = users_fixture['disabled']
        payload = {'user_id': disabled.id, 'pin': '0000'}
        res = client.post('/api/auth/pin-login/', payload, format='json')
        assert res.status_code == 401

    def test_verify_manager_pin_success(self, client, users_fixture):
        """Manager PIN returns 200."""
        res = client.post('/api/auth/verify-manager/', {'pin': '9999'}, format='json')
        assert res.status_code == 200
        assert res.data['status'] == 'success'

    def test_verify_manager_pin_rejection(self, client, users_fixture):
        """Non-manager or incorrect PIN returns 403."""
        # Non-manager PIN
        res1 = client.post('/api/auth/verify-manager/', {'pin': '1234'}, format='json')
        assert res1.status_code == 403
        
        # Wrong PIN
        res2 = client.post('/api/auth/verify-manager/', {'pin': '7777'}, format='json')
        assert res2.status_code == 403

    def test_change_pin_authenticated(self, client, users_fixture):
        """Authenticated user can update their own 4-digit PIN."""
        bartender = users_fixture['bartender']
        client.force_authenticate(user=bartender)

        res = client.post('/api/auth/change-pin/', {'pin': '5678'}, format='json')
        assert res.status_code == 200
        bartender.refresh_from_db()
        assert bartender.pin == '5678'

    def test_change_pin_validation(self, client, users_fixture):
        """Rejects non-4-digit PINs."""
        client.force_authenticate(user=users_fixture['bartender'])
        
        res_short = client.post('/api/auth/change-pin/', {'pin': '12'}, format='json')
        assert res_short.status_code == 400
        
        res_letters = client.post('/api/auth/change-pin/', {'pin': 'abcd'}, format='json')
        assert res_letters.status_code == 400

    def test_change_pin_unauthenticated(self, client):
        """Anonymous user cannot change PIN."""
        res = client.post('/api/auth/change-pin/', {'pin': '5678'}, format='json')
        assert res.status_code == 401
