from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import get_user_model
from django.db.models import Q
from api.serializers.auth import CustomTokenObtainPairSerializer, UserSerializer
from api.permissions import IsAdminUserRole

User = get_user_model()

class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

class UserViewSet(viewsets.ModelViewSet):
    """Admin endpoint to manage system users and set their PINs."""
    queryset = User.objects.all().order_by('-is_active_user', 'username')
    serializer_class = UserSerializer
    permission_classes = [IsAdminUserRole]

    def perform_create(self, serializer):
        user = serializer.save()
        user.set_unusable_password()
        user.save()

class PublicUserListView(APIView):
    """Public endpoint for the login screen to show active staff cards."""
    permission_classes = [] 

    def get(self, request):
        users = User.objects.filter(is_active_user=True, is_active=True).values('id', 'username', 'role')
        return Response(users)

class PinLoginView(APIView):
    """Authenticates a user via ID and 4-digit PIN."""
    permission_classes = [] 

    def post(self, request):
        user_id = request.data.get('user_id')
        pin = request.data.get('pin')

        try:
            user = User.objects.get(id=user_id, pin=pin, is_active_user=True, is_active=True)
            
            refresh = RefreshToken.for_user(user)
            refresh['username'] = user.username
            refresh['role'] = 'admin' if user.is_superuser else user.role

            return Response({
                'refresh': str(refresh),
                'access': str(refresh.access_token),
            })
        except User.DoesNotExist:
            return Response({'error': 'Invalid PIN'}, status=status.HTTP_401_UNAUTHORIZED)

class VerifyManagerPinView(APIView):
    """Checks if a provided PIN belongs strictly to an active Admin, Manager, or Superuser."""
    permission_classes = [] 

    def post(self, request):
        pin = request.data.get('pin')
        if not pin:
            return Response({'error': 'PIN required'}, status=status.HTTP_400_BAD_REQUEST)

        # FIXED: Explicitly filter only admin, manager, or superusers
        is_manager = User.objects.filter(
            pin=pin, 
            is_active_user=True, 
            is_active=True
        ).filter(
            Q(role__in=['admin', 'manager']) | Q(is_superuser=True)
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
