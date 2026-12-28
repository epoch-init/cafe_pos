import pytest
from io import BytesIO
from PIL import Image
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import Setting

User = get_user_model()

@pytest.fixture
def client():
    return APIClient()

def create_test_image(filename="bg.jpg"):
    file = BytesIO()
    image = Image.new("RGB", (100, 100), color=(249, 115, 22))
    image.save(file, "JPEG")
    file.seek(0)
    return SimpleUploadedFile(filename, file.read(), content_type="image/jpeg")

@pytest.mark.django_db
class TestSetupSuite:

    def test_setup_status_uninitialized_default_name(self, client):
        Setting.objects.all().delete()
        User.objects.all().delete()

        res = client.get('/api/setup/status/')
        assert res.status_code == 200
        assert res.data['is_setup_completed'] is False
        assert res.data['venue_name'] == 'Zemen Lounge'
        assert res.data['font_scale'] == 100
        assert res.data['receipt_font_scale'] == 100
        assert 'login_background' in res.data

    def test_setup_status_requires_both_flag_and_superuser(self, client):
        Setting.objects.all().delete()
        User.objects.all().delete()

        Setting.objects.create(is_setup_completed=True, venue_name='FlagOnly')
        res_no_user = client.get('/api/setup/status/')
        assert res_no_user.status_code == 200
        assert res_no_user.data['is_setup_completed'] is False

        User.objects.create_superuser(username='super_admin', password='password123', role='superadmin')
        res_ready = client.get('/api/setup/status/')
        assert res_ready.status_code == 200
        assert res_ready.data['is_setup_completed'] is True

    def test_setup_initialize_persists_is_setup_completed_in_database(self, client):
        Setting.objects.all().delete()
        User.objects.all().delete()

        bg_file = create_test_image("lounge_bg.jpg")
        payload = {
            'venue_name': 'Massawa Seafood & Lounge',
            'footer_text': 'Finest Seafood & Cocktails by the Red Sea',
            'username': 'owner_habte',
            'password': 'SecureAlphanumeric2026!',
            'login_background': bg_file
        }
        res = client.post('/api/setup/initialize/', payload, format='multipart')
        assert res.status_code == 200
        assert res.data['status'] == 'success'
        assert res.data['is_setup_completed'] is True
        assert res.data['venue_name'] == 'Massawa Seafood & Lounge'
        assert res.data['font_scale'] == 100
        assert res.data['login_background'] is not None

        setting = Setting.objects.first()
        assert setting.is_setup_completed is True
        assert setting.venue_name == 'Massawa Seafood & Lounge'
        assert 'lounge_bg' in setting.login_background.name
        assert setting.login_background.name.endswith('.jpg')

    def test_superadmin_can_update_receipt_font_scale(self, client):
        """Super-admin can update receipt_font_scale in 10% steps."""
        setting = Setting.objects.create(
            venue_name='Old Bar',
            footer_text='Old Footer',
            font_scale=100,
            is_setup_completed=True
        )
        super_admin = User.objects.create_superuser(
            username='boss',
            password='password123',
            role='superadmin'
        )

        client.force_authenticate(user=super_admin)

        payload = {
            'venue_name': 'Zemen Royal Lounge',
            'footer_text': 'Modern Eritrean Dining',
            'receipt_font_scale': '120'
        }
        res_patch = client.patch('/api/setup/settings/', payload, format='json')
        assert res_patch.status_code == 200
        assert res_patch.data['font_scale'] == 120
        assert res_patch.data['receipt_font_scale'] == 120

        setting.refresh_from_db()
        assert setting.font_scale == 120

    def test_standard_admin_forbidden_from_editing_venue_settings(self, client):
        admin_user = User.objects.create_user(username='admin_regular', password='password123', role='admin')
        client.force_authenticate(user=admin_user)

        res = client.patch('/api/setup/settings/', {'receipt_font_scale': 120}, format='json')
        assert res.status_code == 403

    def test_non_superadmin_forbidden_from_editing_venue_settings(self, client):
        cashier = User.objects.create_user(username='cashier_ian', password='password123', role='cashier')
        client.force_authenticate(user=cashier)

        res = client.patch('/api/setup/settings/', {'venue_name': 'Hacked Name'}, format='json')
        assert res.status_code == 403

    def test_setup_initialize_validation(self, client):
        Setting.objects.all().delete()
        User.objects.all().delete()

        res_missing = client.post('/api/setup/initialize/', {'venue_name': 'Test'}, format='json')
        assert res_missing.status_code == 400

        res_short = client.post('/api/setup/initialize/', {
            'venue_name': 'Test',
            'username': 'admin',
            'password': '123'
        }, format='json')
        assert res_short.status_code == 400

    def test_setup_initialize_cannot_run_twice(self, client):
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
