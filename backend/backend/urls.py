"""
URL configuration for backend project.

Prepared for standalone Nuitka packaging, embedded React SPA serving,
and persistent media/static asset delivery (including Django Admin CSS/JS).
"""

import os
from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.views.static import serve
from django.http import HttpResponse, Http404

# Determine frontend production build directory (Vite: frontend/dist, CRA: build)
FRONTEND_BUILD_DIR = os.path.join(settings.BASE_DIR, 'frontend', 'dist')
if not os.path.exists(FRONTEND_BUILD_DIR):
    FRONTEND_BUILD_DIR = os.path.join(settings.BASE_DIR, 'build')

def serve_react_app(request):
    """
    Catch-all view to serve the React SPA index.html for all frontend routes.
    """
    for build_dir in [
        FRONTEND_BUILD_DIR,
        os.path.join(settings.BASE_DIR, 'frontend', 'dist'),
        os.path.join(settings.BASE_DIR, 'build'),
    ]:
        index_file = os.path.join(build_dir, 'index.html')
        if os.path.exists(index_file):
            with open(index_file, 'r', encoding='utf-8') as f:
                return HttpResponse(f.read(), content_type='text/html')

    raise Http404(
        "React frontend build not found. "
        "Run 'npm run build' inside frontend/ directory to generate production assets."
    )

urlpatterns = [
    # Django Admin Center
    path('admin/', admin.site.urls),

    # All API Endpoints (Auth, POS, Shifts, Tables, Sales, Reports, DRM, Printers)
    path('api/', include('api.urls')),
]

# Serve Django Admin and system static files persistently in standalone production
urlpatterns += [
    re_path(r'^static/(?P<path>.*)$', serve, {
        'document_root': settings.STATIC_ROOT
    }),
]

# Serve Media files persistently (Product photos, setting logos, login wallpaper)
# Works in both DEBUG and standalone Nuitka executable runs
urlpatterns += [
    re_path(r'^media/(?P<path>.*)$', serve, {
        'document_root': settings.MEDIA_ROOT
    }),
]

# Serve Locales (Bilingual i18n JSON files)
urlpatterns += [
    re_path(r'^locales/(?P<path>.*)$', serve, {
        'document_root': os.path.join(FRONTEND_BUILD_DIR, 'locales')
    }),
]

# Serve Vite / CRA assets directory (/assets/...)
urlpatterns += [
    re_path(r'^assets/(?P<path>.*)$', serve, {
        'document_root': os.path.join(FRONTEND_BUILD_DIR, 'assets')
    }),
]

# Matches root files like favicon.ico, manifest.json, robots.txt, background.jpg, etc.
urlpatterns += [
    re_path(r'^(?P<path>[^/]+\.(?:ico|png|json|txt|svg|webp|jpg|jpeg|js|css))$', serve, {
        'document_root': FRONTEND_BUILD_DIR
    }),
]

# Catch-all route to serve the React Single Page App
# Any URL that doesn't match API, admin, media, or static files serves index.html
urlpatterns += [
    re_path(r'^.*$', serve_react_app, name='react-app'),
]
