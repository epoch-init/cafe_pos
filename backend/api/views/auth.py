from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import get_user_model
from django.db.models import Q
from api.serializers.auth import CustomTokenObtainPairSerializer

User = get_user_model()

class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

class PublicUserListView(APIView):
    """Returns active staff for the card login screen, strictly hiding super-admins."""
    authentication_classes = []
    permission_classes = [] 

    def get(self, request):
        users = (
            User.objects.filter(is_active_user=True, is_active=True)
            .exclude(is_superuser=True)
            .exclude(role='superadmin')
            .values('id', 'username', 'role')
        )
        return Response(users)

class PinLoginView(APIView):
    """Authenticates staff via user ID and 4-digit PIN."""
    authentication_classes = []
    permission_classes = [] 

    def post(self, request):
        user_id = request.data.get('user_id')
        pin = request.data.get('pin')

        try:
            user = User.objects.get(id=user_id, pin=pin, is_active_user=True, is_active=True)
            
            refresh = RefreshToken.for_user(user)
            refresh['username'] = user.username
            refresh['role'] = 'superadmin' if (user.is_superuser or user.role == 'superadmin') else user.role
            refresh['is_superuser'] = bool(user.is_superuser or user.role == 'superadmin')

            return Response({
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            })
        except User.DoesNotExist:
            return Response({'error': 'Invalid PIN'}, status=status.HTTP_401_UNAUTHORIZED)

class VerifyManagerPinView(APIView):
    """Validates manager or super-admin clearance for overrides."""
    authentication_classes = []
    permission_classes = [] 

    def post(self, request):
        pin = request.data.get('pin')
        if not pin:
            return Response({'error': 'PIN required'}, status=status.HTTP_400_BAD_REQUEST)

        is_manager = User.objects.filter(
            pin=pin, 
            is_active_user=True, 
            is_active=True
        ).filter(
            Q(role__in=['admin', 'manager', 'superadmin']) | Q(is_superuser=True)
        ).exists()
        
        if is_manager:
            return Response({'status': 'success'})
        return Response({'error': 'Invalid Manager PIN'}, status=status.HTTP_403_FORBIDDEN)

class ChangePinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        new_pin = request.data.get('pin')
        if not new_pin or len(new_pin) != 4 or not new_pin.isdigit():
            return Response({'error': 'PIN must be exactly 4 digits.'}, status=status.HTTP_400_BAD_REQUEST)
        
        request.user.pin = new_pin
        request.user.save()
        return Response({'status': 'success', 'message': 'PIN changed successfully.'})
