from django.apps import AppConfig
from django.db.backends.signals import connection_created

def configure_sqlite_performance_pragmas(sender, connection, **kwargs):
    """
    Tuning for SQLite on offline multi-device LAN POS deployments:
    1. WAL (Write-Ahead Logging): Allows simultaneous readers while writing (no 'database locked' on tablets).
    2. synchronous = NORMAL: Reduces disk flushes while maintaining full ACID safety under WAL.
    3. mmap_size = 256MB: Uses OS memory-mapped I/O for instant reads.
    4. cache_size = -64000: Allocates 64MB of RAM for database cache.
    5. temp_store = MEMORY: Keeps temporary tables and sorting indices in RAM.
    """
    if connection.vendor == 'sqlite':
        with connection.cursor() as cursor:
            cursor.execute("PRAGMA journal_mode = WAL;")
            cursor.execute("PRAGMA synchronous = NORMAL;")
            cursor.execute("PRAGMA mmap_size = 268435456;")
            cursor.execute("PRAGMA cache_size = -64000;")
            cursor.execute("PRAGMA temp_store = MEMORY;")

class ApiConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "api"

    def ready(self):
        connection_created.connect(configure_sqlite_performance_pragmas)
