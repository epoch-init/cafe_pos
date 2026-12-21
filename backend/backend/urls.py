"""
URL configuration for backend project.

Prepared for standalone Nuitka packaging, embedded React SPA serving,
and high-speed cached asset delivery over local LAN networks.
"""

import os
from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.views.static import serve
from django.http import HttpResponse, Http404

FRONTEND_BUILD_DIR = os.path.join(settings.BASE_DIR, 'frontend', 'dist')
if not os.path.exists(FRONTEND_BUILD_DIR):
    FRONTEND_BUILD_DIR = os.path.join(settings.BASE_DIR, 'build')

def serve_cached_asset(request, path, document_root=None):
    """
    Serves hashed Vite frontend bundles with 1-year immutable caching headers.
    Loads instantaneously (0ms) from device memory cache on repeat visits/refreshes.
    """
    response = serve(request, path, document_root=document_root)
    response['Cache-Control'] = 'public, max-age=31536000, immutable'
    return response

def serve_react_app(request):
    """Catch-all view to serve the React SPA index.html."""
    for build_dir in [
        FRONTEND_BUILD_DIR,
        os.path.join(settings.BASE_DIR, 'frontend', 'dist'),
        os.path.join(settings.BASE_DIR, 'build'),
    ]:
        index_file = os.path.join(build_dir, 'index.html')
        if os.path.exists(index_file):
            with open(index_file, 'r', encoding='utf-8') as f:
                response = HttpResponse(f.read(), content_type='text/html')
                # Never aggressively cache index.html so client updates register cleanly
                response['Cache-Control'] = 'no-cache, must-revalidate'
                return response

    raise Http404(
        "React frontend build not found. "
        "Run 'npm run build' inside frontend/ directory to generate production assets."
    )

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('api.urls')),
]

# Static assets: Django admin CSS/JS
urlpatterns += [
    re_path(r'^static/(?P<path>.*)$', serve, {
        'document_root': settings.STATIC_ROOT
    }),
]

# Media files: Product photos, setting logos, login wallpaper
urlpatterns += [
    re_path(r'^media/(?P<path>.*)$', serve, {
        'document_root': settings.MEDIA_ROOT
    }),
]

# Locales: Bilingual i18n JSON files
urlpatterns += [
    re_path(r'^locales/(?P<path>.*)$', serve, {
        'document_root': os.path.join(FRONTEND_BUILD_DIR, 'locales')
    }),
]

# Content-hashed Vite bundles (/assets/...) served with 1-year immutable cache
urlpatterns += [
    re_path(r'^assets/(?P<path>.*)$', serve_cached_asset, {
        'document_root': os.path.join(FRONTEND_BUILD_DIR, 'assets')
    }),
]

# Root static files: favicon.ico, manifest.json, background.jpg, etc.
urlpatterns += [
    re_path(r'^(?P<path>[^/]+\.(?:ico|png|json|txt|svg|webp|jpg|jpeg|js|css))$', serve, {
        'document_root': FRONTEND_BUILD_DIR
    }),
]

# Catch-all route to serve the React Single Page App
urlpatterns += [
    re_path(r'^.*$', serve_react_app, name='react-app'),
]
