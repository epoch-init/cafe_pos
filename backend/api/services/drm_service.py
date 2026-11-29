import os
import sys
import uuid
import secrets
import hashlib
import hmac
import subprocess
from django.utils import timezone
from api.models import Setting, Product

# Master secret key embedded inside compiled Nuitka binary
MASTER_SECRET_KEY = os.environ.get(
    "ZEMEN_DRM_MASTER_KEY",
    "ZEMEN_POS_MASTER_CRYPTO_SEED_2026_OFFLINE_SECRET_KEY"
)

TRIAL_MAX_PRODUCTS = 5
TRIAL_MAX_VARIANTS_PER_PRODUCT = 2

def get_machine_fingerprint():
    """
    Extracts hardware fingerprints (Motherboard UUID, CPU, Disk, MAC)
    and hashes them into a clean, human-readable machine identifier.
    """
    # Allow override for testing environments
    override_id = os.environ.get("ZEMEN_DRM_MACHINE_ID")
    if override_id:
        return override_id

    raw_tokens = []

    # Windows hardware queries
    if sys.platform == "win32":
        try:
            # Motherboard UUID
            out = subprocess.check_output("wmic csproduct get uuid", shell=True).decode()
            lines = [l.strip() for l in out.splitlines() if l.strip() and "UUID" not in l]
            if lines:
                raw_tokens.append(lines[0])
        except Exception:
            pass

        try:
            # Baseboard Serial Number
            out = subprocess.check_output("wmic baseboard get serialnumber", shell=True).decode()
            lines = [l.strip() for l in out.splitlines() if l.strip() and "SerialNumber" not in l]
            if lines:
                raw_tokens.append(lines[0])
        except Exception:
            pass

    elif sys.platform.startswith("linux"):
        for path in ["/etc/machine-id", "/var/lib/dbus/machine-id", "/sys/class/dmi/id/product_uuid"]:
            if os.path.exists(path):
                try:
                    with open(path, "r") as f:
                        content = f.read().strip()
                        if content:
                            raw_tokens.append(content)
                except Exception:
                    pass

    # Universal hardware fallback: MAC address + Node name
    try:
        raw_tokens.append(str(uuid.getnode()))
        raw_tokens.append(str(os.environ.get("COMPUTERNAME", os.environ.get("HOSTNAME", ""))))
    except Exception:
        pass

    combined = ":".join(raw_tokens) if raw_tokens else "UNIVERSAL_FALLBACK_DEVICE_TOKEN"
    digest = hashlib.sha256(combined.encode("utf-8")).hexdigest().upper()

    # Format: ZMN-XXXX-XXXX-XXXX
    return f"ZMN-{digest[0:4]}-{digest[4:8]}-{digest[8:12]}"

def generate_nonce():
    """Generates an 8-character cryptographic alphanumeric nonce."""
    return secrets.token_hex(4).upper()

def compute_activation_signature(machine_id, nonce):
    """
    Derives the cryptographically valid activation key for a given machine_id and nonce.
    Formatted as XXXX-XXXX-XXXX-XXXX (16 characters).
    """
    clean_mid = machine_id.strip().upper()
    clean_nonce = nonce.strip().upper()
    payload = f"{clean_mid}:{clean_nonce}".encode("utf-8")
    
    digest = hmac.new(MASTER_SECRET_KEY.encode("utf-8"), payload, hashlib.sha256).hexdigest().upper()
    return f"{digest[0:4]}-{digest[4:8]}-{digest[8:12]}-{digest[12:16]}"

def get_or_create_setting():
    setting, _ = Setting.objects.get_or_create(id=1)
    if not setting.is_activated and not setting.activation_nonce:
        setting.activation_nonce = generate_nonce()
        setting.save()
    return setting

def is_system_activated():
    """Returns True if the software license has been successfully unlocked on this machine."""
    setting = get_or_create_setting()
    return bool(setting.is_activated)

def verify_and_activate(activation_key):
    """
    Verifies the submitted activation key against current machine_id and current nonce.
    If valid, marks the system permanently activated and consumes the nonce.
    """
    setting = get_or_create_setting()
    
    if setting.is_activated:
        return True, "Software is already permanently activated."

    current_mid = get_machine_fingerprint()
    current_nonce = setting.activation_nonce

    if not current_nonce:
        return False, "No active activation session. Please refresh your QR code."

    # Normalize key (strip hyphens and whitespace)
    normalized_input = activation_key.replace("-", "").replace(" ", "").strip().upper()
    expected_key = compute_activation_signature(current_mid, current_nonce).replace("-", "").upper()

    if normalized_input == expected_key:
        setting.is_activated = True
        setting.license_key = f"{normalized_input[0:4]}-{normalized_input[4:8]}-{normalized_input[8:12]}-{normalized_input[12:16]}"
        setting.activation_nonce = None  # Consume the one-time nonce immediately
        setting.activated_at = timezone.now()
        setting.save()
        return True, "License successfully verified. All limits unlocked permanently."

    return False, "Invalid activation key. Ensure you scanned the current QR code on this machine."

def get_drm_status():
    """Returns the full licensing status, current machine fingerprint, and nonce."""
    setting = get_or_create_setting()
    current_mid = get_machine_fingerprint()
    product_count = Product.objects.count()

    # The payload encoded inside the QR code
    qr_payload = f"ZMN_ACT:{current_mid}:{setting.activation_nonce or 'ACTIVATED'}"

    return {
        "is_activated": setting.is_activated,
        "machine_id": current_mid,
        "nonce": setting.activation_nonce,
        "qr_payload": qr_payload,
        "product_count": product_count,
        "max_products": TRIAL_MAX_PRODUCTS,
        "max_variants": TRIAL_MAX_VARIANTS_PER_PRODUCT,
        "venue_name": setting.venue_name,
        "activated_at": setting.activated_at
    }
