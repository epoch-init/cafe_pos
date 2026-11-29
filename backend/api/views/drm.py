from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from api.permissions import IsAdminUserRole, IsCashierOrAdmin
from api.services.drm_service import (
    get_drm_status, 
    verify_and_activate, 
    get_or_create_setting, 
    generate_nonce
)

class DRMStatusView(APIView):
    """Returns DRM licensing status, Machine ID, and QR activation payload."""
    permission_classes = [IsCashierOrAdmin]

    def get(self, request):
        return Response(get_drm_status())

class DRMRefreshNonceView(APIView):
    """Generates a fresh one-time nonce and updates the QR payload."""
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        setting = get_or_create_setting()
        if not setting.is_activated:
            setting.activation_nonce = generate_nonce()
            setting.save()
        return Response(get_drm_status())

class DRMActivateView(APIView):
    """Verifies the one-time activation key and permanently unlocks the installation."""
    permission_classes = [IsCashierOrAdmin]

    def post(self, request):
        key = request.data.get("activation_key", "").strip()
        if not key:
            return Response({"error": "Activation key is required."}, status=status.HTTP_400_BAD_REQUEST)

        success, message = verify_and_activate(key)
        if success:
            return Response({"status": "success", "message": message, "drm_status": get_drm_status()})
        return Response({"error": message}, status=status.HTTP_400_BAD_REQUEST)
