"""
Django settings for backend project.

Prepared for standalone Nuitka compilation and local offline POS execution.
"""

from pathlib import Path
import os
import sys
from datetime import timedelta

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent

# --- BULLETPROOF STORAGE FIX FOR NUITKA COMPILED BINARIES ---
# In Nuitka --onefile mode, the binary unpacks code to a temp folder, but sets
# NUITKA_ONEFILE_BINARY to the actual persistent .exe location. We anchor storage
# in the folder containing the executable so db.sqlite3 and media/ are never lost on exit.
def get_persistent_dir():
    # 1. Environment variable override
    env_dir = os.environ.get('ZEMEN_POS_BASE_DIR') or os.environ.get('LODI_POS_BASE_DIR') or os.environ.get('INVENTOR_IO_BASE_DIR')
    if env_dir:
        return Path(env_dir).resolve()

    # 2. Nuitka onefile executable path
    nuitka_binary = os.environ.get('NUITKA_ONEFILE_BINARY')
    if nuitka_binary:
        return Path(nuitka_binary).resolve().parent

    # 3. Invoked binary argument on Windows
    if sys.argv and sys.argv[0]:
        argv_p = Path(sys.argv[0]).resolve()
        if argv_p.is_file() and argv_p.suffix.lower() in ('.exe', '.bin'):
            return argv_p.parent

    # 4. Standard frozen executable
    if getattr(sys, 'frozen', False):
        exe_p = Path(sys.executable).resolve()
        if 'temp' not in str(exe_p).lower() and 'tmp' not in str(exe_p).lower():
            return exe_p.parent

    # 5. Fallback in development
    return BASE_DIR

PERSISTENT_DIR = get_persistent_dir()
os.makedirs(PERSISTENT_DIR, exist_ok=True)

# Persistent Database File Path (Placed right next to zemen-pos.exe)
DATABASE_FILE = PERSISTENT_DIR / 'db.sqlite3'

# Persistent Media Directory (Placed right next to zemen-pos.exe and db.sqlite3)
MEDIA_DIR = PERSISTENT_DIR / 'media'
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
(MEDIA_DIR / 'products').mkdir(parents=True, exist_ok=True)
(MEDIA_DIR / 'settings').mkdir(parents=True, exist_ok=True)

MEDIA_URL = '/media/'
MEDIA_ROOT = str(MEDIA_DIR)

# SECURITY WARNING: keep the secret key used in production secret!
SECRET_KEY = os.environ.get(
    'DJANGO_SECRET_KEY',
    'django-insecure-zemen-pos-offline-standalone-production-secret-2026'
)

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = os.environ.get('DJANGO_DEBUG', 'True').lower() in ('true', '1', 'yes')

ALLOWED_HOSTS = ['*']

# Application definition
INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',

    # Third party
    'rest_framework',
    'corsheaders',

    # Local
    'api',
]

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',  # MUST be at the top
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'backend.urls'

# Dynamic template directories for built frontend bundles
TEMPLATE_DIRS = [
    d for d in [
        os.path.join(BASE_DIR, 'frontend', 'dist'),
        os.path.join(BASE_DIR, 'build'),
        os.path.join(BASE_DIR, 'templates'),
    ] if os.path.isdir(d)
]

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': TEMPLATE_DIRS,
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'backend.wsgi.application'

# Database: Persisted in PERSISTENT_DIR next to executable
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': DATABASE_FILE,
    }
}

# Custom User Model
AUTH_USER_MODEL = 'api.User'

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator',},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator',},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator',},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator',},
]

# Internationalization & Robust Timezone Fallback for Nuitka on Windows
LANGUAGE_CODE = 'en-us'

try:
    import zoneinfo
    zoneinfo.ZoneInfo('Africa/Asmara')
    TIME_ZONE = 'Africa/Asmara'
except Exception:
    try:
        import zoneinfo
        zoneinfo.ZoneInfo('Africa/Nairobi')
        TIME_ZONE = 'Africa/Nairobi'
    except Exception:
        TIME_ZONE = 'UTC'

USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = '/static/'
STATIC_ROOT = os.path.join(PERSISTENT_DIR, 'staticfiles')

STATICFILES_DIRS = [
    d for d in [
        os.path.join(BASE_DIR, 'frontend', 'dist', 'static'),
        os.path.join(BASE_DIR, 'frontend', 'dist'),
        os.path.join(BASE_DIR, 'build', 'static'),
        os.path.join(BASE_DIR, 'build'),
        os.path.join(BASE_DIR, 'static'),
    ] if os.path.isdir(d)
]

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# CORS Configuration (Allow LAN POS devices and touch terminals)
CORS_ALLOW_ALL_ORIGINS = True

# REST Framework Configuration
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': (
        'rest_framework_simplejwt.authentication.JWTAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ),
    'DEFAULT_PERMISSION_CLASSES': (
        'rest_framework.permissions.IsAuthenticated',
    )
}

# JWT Token Configuration (Extended lifetimes suitable for offline LAN bar shifts)
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(days=7),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=14),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': False,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}
