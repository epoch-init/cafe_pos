import pytest
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.fixture
def users_fixture():
    admin = User.objects.create_user(username='admin_boss', password='password123', pin='9999')
    admin.role = 'admin'
    admin.is_active_user = True
    admin.save()

    waitstaff = User.objects.create_user(username='waitstaff_bob', password='password123', pin='1234')
    waitstaff.role = 'waitstaff'
    waitstaff.is_active_user = True
    waitstaff.save()

    disabled_staff = User.objects.create_user(username='inactive_ian', password='password123', pin='0000')
    disabled_staff.role = 'cashier'
    disabled_staff.is_active_user = False
    disabled_staff.save()

    master_super = User.objects.create_superuser(username='master_owner', password='password123', pin='8888')
    master_super.role = 'superadmin'
    master_super.is_active_user = True
    master_super.save()

    return {
        'admin': admin,
        'waitstaff': waitstaff,
        'disabled': disabled_staff,
        'master_super': master_super,
    }

@pytest.mark.django_db
class TestAuthSuite:

    def test_public_user_list(self, client, users_fixture):
        res = client.get('/api/auth/public-users/')
        assert res.status_code == 200
        usernames = [u['username'] for u in res.data]
        assert 'admin_boss' in usernames
        assert 'waitstaff_bob' in usernames
        assert 'inactive_ian' not in usernames
        assert 'master_owner' not in usernames

    def test_pin_login_success(self, client, users_fixture):
        staff = users_fixture['waitstaff']
        payload = {'user_id': staff.id, 'pin': '1234'}
        res = client.post('/api/auth/pin-login/', payload, format='json')
        assert res.status_code == 200
        assert 'access' in res.data
        assert 'refresh' in res.data

    def test_pin_login_invalid_pin(self, client, users_fixture):
        staff = users_fixture['waitstaff']
        payload = {'user_id': staff.id, 'pin': '9999'}
        res = client.post('/api/auth/pin-login/', payload, format='json')
        assert res.status_code == 401
        assert res.data['error'] == 'Invalid PIN'

    def test_pin_login_inactive_user(self, client, users_fixture):
        disabled = users_fixture['disabled']
        payload = {'user_id': disabled.id, 'pin': '0000'}
        res = client.post('/api/auth/pin-login/', payload, format='json')
        assert res.status_code == 401

    def test_verify_manager_pin_success(self, client, users_fixture):
        res = client.post('/api/auth/verify-manager/', {'pin': '9999'}, format='json')
        assert res.status_code == 200
        assert res.data['status'] == 'success'

    def test_verify_manager_pin_rejection(self, client, users_fixture):
        res1 = client.post('/api/auth/verify-manager/', {'pin': '1234'}, format='json')
        assert res1.status_code == 403
        
        res2 = client.post('/api/auth/verify-manager/', {'pin': '7777'}, format='json')
        assert res2.status_code == 403

    def test_change_pin_authenticated(self, client, users_fixture):
        staff = users_fixture['waitstaff']
        client.force_authenticate(user=staff)

        res = client.post('/api/auth/change-pin/', {'pin': '5678'}, format='json')
        assert res.status_code == 200
        staff.refresh_from_db()
        assert staff.pin == '5678'

    def test_change_pin_validation(self, client, users_fixture):
        client.force_authenticate(user=users_fixture['waitstaff'])
        
        res_short = client.post('/api/auth/change-pin/', {'pin': '12'}, format='json')
        assert res_short.status_code == 400
        
        res_letters = client.post('/api/auth/change-pin/', {'pin': 'abcd'}, format='json')
        assert res_letters.status_code == 400

    def test_change_pin_unauthenticated(self, client):
        res = client.post('/api/auth/change-pin/', {'pin': '5678'}, format='json')
        assert res.status_code == 401
