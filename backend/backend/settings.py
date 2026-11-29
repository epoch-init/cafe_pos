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
# When running as a frozen executable (sys.frozen), store data next to the .exe,
# or in the location defined by ZEMEN_POS_BASE_DIR, so data survives temp folder cleanup.
persistent_env = os.environ.get('ZEMEN_POS_BASE_DIR', os.environ.get('LODI_POS_BASE_DIR', os.environ.get('INVENTOR_IO_BASE_DIR')))
if persistent_env:
    PERSISTENT_DIR = Path(persistent_env)
else:
    if getattr(sys, 'frozen', False):
        PERSISTENT_DIR = Path(sys.executable).resolve().parent
    else:
        PERSISTENT_DIR = BASE_DIR

os.makedirs(PERSISTENT_DIR, exist_ok=True)

# Persistent Database File Path
DATABASE_FILE = PERSISTENT_DIR / 'db.sqlite3'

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

# Check if whitenoise is available in the environment (common for standalone builds)
try:
    import whitenoise
    HAS_WHITENOISE = True
    INSTALLED_APPS.append('whitenoise.runserver_nostatic')
except ImportError:
    HAS_WHITENOISE = False

MIDDLEWARE = [
    'corsheaders.middleware.CorsMiddleware',  # MUST be at the top
    'django.middleware.security.SecurityMiddleware',
]

if HAS_WHITENOISE:
    MIDDLEWARE.append('whitenoise.middleware.WhiteNoiseMiddleware')

MIDDLEWARE.extend([
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
])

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

# Media files: Stored in PERSISTENT_DIR/media so product images survive restarts
MEDIA_URL = '/media/'
MEDIA_ROOT = os.path.join(PERSISTENT_DIR, 'media')
os.makedirs(MEDIA_ROOT, exist_ok=True)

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
