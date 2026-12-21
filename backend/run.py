"""
Standalone Desktop Runner and CLI Entrypoint for Zemen POS.
Used as the compilation target for Nuitka standalone executables.
"""

import os
import sys
import time
import webbrowser
import threading
from pathlib import Path

# --- LOCATE PERSISTENT EXECUTABLE DIRECTORY ---
# Nuitka onefile extracts code to a temp directory, but sets NUITKA_ONEFILE_BINARY
# to the true location of the .exe file. We anchor ZEMEN_POS_BASE_DIR next to the .exe.
if 'NUITKA_ONEFILE_BINARY' in os.environ:
    APP_DIR = Path(os.environ['NUITKA_ONEFILE_BINARY']).resolve().parent
elif sys.argv and sys.argv[0] and Path(sys.argv[0]).suffix.lower() in ('.exe', '.bin'):
    APP_DIR = Path(sys.argv[0]).resolve().parent
else:
    APP_DIR = Path(__file__).resolve().parent

os.environ['ZEMEN_POS_BASE_DIR'] = str(APP_DIR)
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')

# Ensure persistent storage directories exist right next to the executable
MEDIA_DIR = APP_DIR / 'media'
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
(MEDIA_DIR / 'products').mkdir(parents=True, exist_ok=True)
(MEDIA_DIR / 'settings').mkdir(parents=True, exist_ok=True)

STATIC_DIR = APP_DIR / 'staticfiles'
STATIC_DIR.mkdir(parents=True, exist_ok=True)

def launch_browser(url):
    """Waits for the local server to bind, then launches the browser."""
    time.sleep(1.8)
    try:
        webbrowser.open(url)
    except Exception:
        pass

def main():
    import django
    django.setup()

    from django.core.management import call_command
    from django.conf import settings

    print("==================================================")
    print("      🍸 ZEMEN POS — STANDALONE DESKTOP RUNNER    ")
    print("==================================================")
    print(f"[*] Executable Location: {APP_DIR}")
    print(f"[*] Persistent Database: {APP_DIR / 'db.sqlite3'}")
    print(f"[*] Persistent Media:    {MEDIA_DIR}")
    print(f"[*] Static Assets:       {STATIC_DIR}")

    # 1. Automatically apply database migrations on launch
    print("[1/4] Verifying and migrating database...")
    try:
        call_command('migrate', interactive=False)
    except Exception as e:
        print(f"Database migration notice: {e}")

    # 2. Automatically collect static files if admin css is missing
    admin_css_marker = Path(settings.STATIC_ROOT) / 'admin' / 'css' / 'base.css'
    if not admin_css_marker.exists():
        print("[2/4] Collecting static assets for Admin Center...")
        try:
            call_command('collectstatic', interactive=False, clear=False)
        except Exception as e:
            print(f"Static assets collection notice: {e}")
    else:
        print("[2/4] Static assets verified.")

    # 3. Configure network port
    port = int(os.environ.get('PORT', 8000))
    url = f"http://127.0.0.1:{port}/"

    # 4. Open browser on launch
    print(f"[3/4] Launching web terminal on {url}...")
    threading.Thread(target=launch_browser, args=(url,), daemon=True).start()

    # 5. Serve the application
    print(f"[4/4] Serving on 0.0.0.0:{port} (accessible across local network).")
    print("      Keep this window open while using the POS. Press Ctrl+C to stop.\n")

    try:
        from waitress import serve
        from backend.wsgi import application
        serve(application, host='0.0.0.0', port=port, threads=6)
    except ImportError:
        call_command('runserver', f'0.0.0.0:{port}', use_reloader=False)

if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] not in ('run', 'start'):
        from django.core.management import execute_from_command_line
        execute_from_command_line(sys.argv)
    else:
        main()
