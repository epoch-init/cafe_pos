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
    override_id = os.environ.get("ZEMEN_DRM_MACHINE_ID")
    if override_id:
        return override_id

    raw_tokens = []

    # Windows hardware queries
    if sys.platform == "win32":
        try:
            out = subprocess.check_output("wmic csproduct get uuid", shell=True).decode()
            lines = [l.strip() for l in out.splitlines() if l.strip() and "UUID" not in l]
            if lines:
                raw_tokens.append(lines[0])
        except Exception:
            pass

        try:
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

    # Universal hardware fallback: MAC address + Hostname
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

def compute_device_signature(machine_id, license_key):
    """
    Computes a cryptographic binding between this specific physical machine and the license key.
    Stored in the database so that copying the database file to another PC invalidates the signature.
    """
    clean_mid = (machine_id or "").strip().upper()
    clean_key = (license_key or "").replace("-", "").strip().upper()
    payload = f"ZMN_BIND:{clean_mid}:{clean_key}".encode("utf-8")
    return hmac.new(MASTER_SECRET_KEY.encode("utf-8"), payload, hashlib.sha256).hexdigest().upper()

def get_or_create_setting():
    setting, _ = Setting.objects.get_or_create(id=1)
    if not setting.is_activated and not setting.activation_nonce:
        setting.activation_nonce = generate_nonce()
        setting.save()
    return setting

def is_system_activated():
    """
    Cryptographically verifies that the software is licensed on THIS PHYSICAL MACHINE.
    If db.sqlite3 was copied from Machine A to Machine B, the device_signature will
    mismatch Machine B's hardware fingerprint, dropping Machine B into Trial Mode.
    """
    setting = get_or_create_setting()
    if not setting.is_activated or not setting.license_key or not setting.device_signature:
        return False

    current_mid = get_machine_fingerprint()
    expected_device_sig = compute_device_signature(current_mid, setting.license_key)

    # Constant-time comparison to prevent timing attacks
    if not hmac.compare_digest(setting.device_signature, expected_device_sig):
        # Database was cloned or transferred to another PC!
        return False

    return True

def get_allowed_trial_product_ids():
    """Returns the set of IDs of the first 5 products allowed in trial mode."""
    return set(Product.objects.order_by('id')[:TRIAL_MAX_PRODUCTS].values_list('id', flat=True))

def verify_and_activate(activation_key):
    """
    Verifies the submitted activation key against current machine_id and nonce.
    If valid:
    - Binds the license to THIS hardware fingerprint via device_signature.
    - Consumes the one-time nonce.
    - Permanently unlocks all products and portions on this computer.
    """
    current_mid = get_machine_fingerprint()
    setting = get_or_create_setting()

    current_nonce = setting.activation_nonce
    if not current_nonce:
        # If no active nonce, generate one for the user
        setting.activation_nonce = generate_nonce()
        setting.save()
        return False, "Activation session expired. A fresh QR code was generated. Please scan and retry."

    normalized_input = activation_key.replace("-", "").replace(" ", "").strip().upper()
    expected_key = compute_activation_signature(current_mid, current_nonce).replace("-", "").upper()

    if normalized_input == expected_key:
        formatted_license = f"{normalized_input[0:4]}-{normalized_input[4:8]}-{normalized_input[8:12]}-{normalized_input[12:16]}"
        
        # Calculate cryptographic device signature tied strictly to this machine
        dev_sig = compute_device_signature(current_mid, formatted_license)

        setting.is_activated = True
        setting.license_key = formatted_license
        setting.device_signature = dev_sig
        setting.activation_nonce = None  # Nonce consumed immediately
        setting.activated_at = timezone.now()
        setting.save()
        return True, "License successfully verified. All menu products unlocked permanently on this machine."

    return False, "Invalid activation key. Ensure you scanned the current QR code on this machine."

def get_drm_status():
    """Returns the full licensing status, current machine fingerprint, and nonce."""
    setting = get_or_create_setting()
    current_mid = get_machine_fingerprint()
    activated = is_system_activated()
    total_products = Product.objects.count()

    # If the database was copied from another machine, regenerate a fresh nonce for this PC
    if not activated and not setting.activation_nonce:
        setting.activation_nonce = generate_nonce()
        setting.save()

    qr_payload = f"ZMN_ACT:{current_mid}:{setting.activation_nonce or 'ACTIVATED'}"

    # Calculate whether this installation is running on a copied/transferred database
    is_cloned_db = bool(setting.is_activated and not activated)

    return {
        "is_activated": activated,
        "is_cloned_db": is_cloned_db,
        "machine_id": current_mid,
        "nonce": setting.activation_nonce,
        "qr_payload": qr_payload,
        "product_count": total_products,
        "max_products": TRIAL_MAX_PRODUCTS,
        "max_variants": TRIAL_MAX_VARIANTS_PER_PRODUCT,
        "venue_name": setting.venue_name,
        "activated_at": setting.activated_at if activated else None
    }
