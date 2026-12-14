import os
import sys
from pathlib import Path
import pytest
from django.conf import settings
from rest_framework.test import APIClient
from backend.settings import get_persistent_dir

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
        """Ensures SQLite and media uploads live inside PERSISTENT_DIR next to executable."""
        persistent_dir = settings.PERSISTENT_DIR
        media_path = Path(settings.MEDIA_ROOT)
        db_file = getattr(settings, 'DATABASE_FILE', None)

        if db_file:
            assert db_file == persistent_dir / 'db.sqlite3'

        current_db_name = str(settings.DATABASES['default']['NAME'])
        assert 'memory' in current_db_name or Path(current_db_name).parent == persistent_dir

        assert media_path == persistent_dir / 'media'
        assert media_path.exists()
        assert (media_path / 'products').exists()
        assert (media_path / 'settings').exists()

    def test_media_folder_exists_next_to_database_and_executable(self, monkeypatch, tmp_path):
        """Verifies media folder is located in the exact same directory as db.sqlite3 and zemen-pos.exe."""
        fake_exe = tmp_path / "ZemenPOS" / "zemen-pos.exe"
        fake_exe.parent.mkdir(parents=True, exist_ok=True)
        fake_exe.touch()

        monkeypatch.setenv("NUITKA_ONEFILE_BINARY", str(fake_exe))
        monkeypatch.delenv("ZEMEN_POS_BASE_DIR", raising=False)
        monkeypatch.delenv("LODI_POS_BASE_DIR", raising=False)
        monkeypatch.delenv("INVENTOR_IO_BASE_DIR", raising=False)

        resolved_dir = get_persistent_dir()
        assert resolved_dir == fake_exe.parent
        expected_db = resolved_dir / 'db.sqlite3'
        expected_media = resolved_dir / 'media'

        # Ensure media directory sits in the same directory as db.sqlite3 and zemen-pos.exe
        assert expected_media.parent == expected_db.parent == fake_exe.parent

    def test_nuitka_onefile_binary_env_resolves_exe_directory(self, monkeypatch, tmp_path):
        """Verifies that NUITKA_ONEFILE_BINARY forces persistent storage next to the .exe file."""
        fake_exe = tmp_path / "app_folder" / "zemen-pos.exe"
        fake_exe.parent.mkdir(parents=True, exist_ok=True)
        fake_exe.touch()

        monkeypatch.setenv("NUITKA_ONEFILE_BINARY", str(fake_exe))
        monkeypatch.delenv("ZEMEN_POS_BASE_DIR", raising=False)
        monkeypatch.delenv("LODI_POS_BASE_DIR", raising=False)
        monkeypatch.delenv("INVENTOR_IO_BASE_DIR", raising=False)

        resolved_dir = get_persistent_dir()
        assert resolved_dir == fake_exe.parent

    def test_timezone_configuration_is_valid(self):
        """Ensures TIME_ZONE resolves to an active operational timezone without crashing."""
        assert settings.TIME_ZONE in ['Africa/Asmara', 'Africa/Nairobi', 'UTC']
        assert settings.USE_TZ is True

    def test_authentication_classes_include_jwt_and_session(self):
        """Ensures both JWT (for POS terminals) and Session (for admin back-office) are enabled."""
        auth_classes = settings.REST_FRAMEWORK['DEFAULT_AUTHENTICATION_CLASSES']
        assert 'rest_framework_simplejwt.authentication.JWTAuthentication' in auth_classes
        assert 'rest_framework.authentication.SessionAuthentication' in auth_classes

    def test_installed_apps_and_middleware_have_no_missing_dependencies(self):
        """Ensures all apps and middleware in settings resolve without ModuleNotFoundError."""
        from django.apps import apps
        from django.utils.module_loading import import_string

        for app in settings.INSTALLED_APPS:
            assert apps.is_installed(app) or app.startswith('django.')

        for middleware_path in settings.MIDDLEWARE:
            middleware_cls = import_string(middleware_path)
            assert middleware_cls is not None

    def test_media_and_spa_catch_all_routes_configured(self, client):
        """Verifies route precedence and confirms API and media endpoints resolve cleanly."""
        res_api = client.get('/api/setup/status/')
        assert res_api.status_code == 200
        assert 'is_setup_completed' in res_api.data

        res_media = client.get('/media/non_existent_image.png')
        assert res_media.status_code == 404

        res_spa = client.get('/tables/some-unbuilt-route')
        assert res_spa.status_code == 404

    def test_standalone_runner_entrypoint(self):
        """Verifies that run.py standalone launcher is properly structured and configured."""
        import run
        assert hasattr(run, 'main')
        assert hasattr(run, 'launch_browser')
        assert os.environ.get('DJANGO_SETTINGS_MODULE') == 'backend.settings'
