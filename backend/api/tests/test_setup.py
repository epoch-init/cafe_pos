import pytest
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Setting

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

@pytest.mark.django_db
class TestSetupSuite:

    def test_setup_status_uninitialized_default_name(self, client):
        """Returns false when no superuser or setup has completed and exposes default Zemen Lounge name."""
        Setting.objects.all().delete()
        User.objects.all().delete()

        res = client.get('/api/setup/status/')
        assert res.status_code == 200
        assert res.data['is_setup_completed'] is False
        assert res.data['venue_name'] == 'Zemen Lounge'

    def test_setup_initialize_custom_venue_name(self, client):
        """Initializes custom venue name, registers super-admin with alphanumeric password, and issues JWT."""
        Setting.objects.all().delete()
        User.objects.all().delete()

        payload = {
            'venue_name': 'Massawa Seafood & Lounge',
            'footer_text': 'Finest Seafood & Cocktails by the Red Sea',
            'username': 'owner_habte',
            'password': 'SecureAlphanumeric2026!'
        }
        res = client.post('/api/setup/initialize/', payload, format='json')
        assert res.status_code == 200
        assert res.data['status'] == 'success'
        assert res.data['venue_name'] == 'Massawa Seafood & Lounge'
        assert 'access' in res.data
        assert 'refresh' in res.data

        # Verify DB updates
        setting = Setting.objects.first()
        assert setting.venue_name == 'Massawa Seafood & Lounge'
        assert setting.is_setup_completed is True
        assert setting.footer_text == 'Finest Seafood & Cocktails by the Red Sea'

        user = User.objects.get(username='owner_habte')
        assert user.is_superuser is True
        assert user.is_staff is True
        assert user.role == 'superadmin'
        assert user.check_password('SecureAlphanumeric2026!') is True

        # Verify PublicUserListView excludes this super-admin
        res_public = client.get('/api/auth/public-users/')
        assert res_public.status_code == 200
        usernames = [u['username'] for u in res_public.data]
        assert 'owner_habte' not in usernames

    def test_setup_initialize_validation(self, client):
        """Rejects short passwords or missing parameters."""
        Setting.objects.all().delete()
        User.objects.all().delete()

        # Missing field
        res_missing = client.post('/api/setup/initialize/', {'venue_name': 'Test'}, format='json')
        assert res_missing.status_code == 400

        # Short password
        res_short = client.post('/api/setup/initialize/', {
            'venue_name': 'Test',
            'username': 'admin',
            'password': '123'
        }, format='json')
        assert res_short.status_code == 400

    def test_setup_initialize_cannot_run_twice(self, client):
        """Prevents hijacking setup once already completed."""
        Setting.objects.create(venue_name='First Venue', is_setup_completed=True)
        User.objects.create_superuser(username='first_admin', password='password123')

        payload = {
            'venue_name': 'Hacker Venue',
            'username': 'intruder',
            'password': 'Password123!'
        }
        res = client.post('/api/setup/initialize/', payload, format='json')
        assert res.status_code == 400
        assert 'already completed' in res.data['error']
