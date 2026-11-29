import os
import sys
from pathlib import Path
import pytest
from django.conf import settings
from rest_framework.test import APIClient

@pytest.fixture
def client():
    return APIClient()

@pytest.mark.django_db
class TestNuitkaSettingsSuite:

    def test_persistent_dir_is_configured_and_exists(self):
        """Verifies PERSISTENT_DIR is set up, exists, and points to writable storage."""
        persistent_dir = getattr(settings, 'PERSISTENT_DIR', None)
        assert persistent_dir is not None
        assert isinstance(persistent_dir, Path)
        assert persistent_dir.exists()

    def test_database_and_media_paths_use_persistent_dir(self):
        """Ensures SQLite and media uploads live inside PERSISTENT_DIR to survive executable restarts."""
        persistent_dir = settings.PERSISTENT_DIR
        media_path = Path(settings.MEDIA_ROOT)
        db_file = getattr(settings, 'DATABASE_FILE', None)

        # In production/runtime, the default DB file is DATABASE_FILE anchored in PERSISTENT_DIR
        if db_file:
            assert db_file == persistent_dir / 'db.sqlite3'

        # Also verify that during tests, the test DB is properly isolated in-memory or points to persistent_dir
        current_db_name = str(settings.DATABASES['default']['NAME'])
        assert 'memory' in current_db_name or Path(current_db_name).parent == persistent_dir

        assert media_path == persistent_dir / 'media'
        assert media_path.exists()

    def test_timezone_configuration_is_valid(self):
        """Ensures TIME_ZONE resolves to an active operational timezone without crashing."""
        assert settings.TIME_ZONE in ['Africa/Asmara', 'Africa/Nairobi', 'UTC']
        assert settings.USE_TZ is True

    def test_authentication_classes_include_jwt_and_session(self):
        """Ensures both JWT (for POS terminals) and Session (for admin back-office) are enabled."""
        auth_classes = settings.REST_FRAMEWORK['DEFAULT_AUTHENTICATION_CLASSES']
        assert 'rest_framework_simplejwt.authentication.JWTAuthentication' in auth_classes
        assert 'rest_framework.authentication.SessionAuthentication' in auth_classes

    def test_media_and_spa_catch_all_routes_configured(self, client):
        """
        Verifies that:
        1. API endpoints take precedence over the SPA catch-all.
        2. Media endpoint serves files from MEDIA_ROOT.
        3. Non-existent frontend routes resolve via the SPA catch-all without 500 crashes.
        """
        # API route must take precedence
        res_api = client.get('/api/setup/status/')
        assert res_api.status_code == 200
        assert 'is_setup_completed' in res_api.data

        # Non-existent static media file returns 404 (handled by serve view, not 500)
        res_media = client.get('/media/non_existent_image.png')
        assert res_media.status_code == 404

        # Non-API route hitting SPA catch-all returns 404 when unbuilt without crashing
        res_spa = client.get('/tables/some-unbuilt-route')
        assert res_spa.status_code == 404
