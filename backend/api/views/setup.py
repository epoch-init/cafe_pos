from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken
from django.contrib.auth import get_user_model
from django.db import transaction
from api.models import Setting

User = get_user_model()

class SetupStatusView(APIView):
    """Public endpoint to check if the initial system onboarding has occurred."""
    permission_classes = []

    def get(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        has_superuser = User.objects.filter(is_superuser=True).exists()
        is_ready = setting.is_setup_completed and has_superuser

        return Response({
            'is_setup_completed': is_ready,
            'venue_name': setting.venue_name,
            'footer_text': setting.footer_text
        })

class SetupInitializeView(APIView):
    """Initializes the venue name and registers the master super-admin account."""
    permission_classes = []

    @transaction.atomic
    def post(self, request):
        setting, _ = Setting.objects.get_or_create(id=1)
        has_superuser = User.objects.filter(is_superuser=True).exists()

        if setting.is_setup_completed and has_superuser:
            return Response(
                {'error': 'System has already completed initial onboarding.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        venue_name = request.data.get('venue_name', '').strip()
        footer_text = request.data.get('footer_text', '').strip()
        username = request.data.get('username', '').strip()
        password = request.data.get('password', '').strip()

        if not venue_name or not username or not password:
            return Response(
                {'error': 'Venue name, username, and password are required.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(password) < 6:
            return Response(
                {'error': 'Super-admin password must be at least 6 characters.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        if User.objects.filter(username=username).exists():
            return Response(
                {'error': 'A user with that username already exists.'}, 
                status=status.HTTP_400_BAD_REQUEST
            )

        # 1. Update Venue Profile
        setting.venue_name = venue_name
        if footer_text:
            setting.footer_text = footer_text
        setting.is_setup_completed = True
        setting.save()

        # 2. Register Super-Admin
        user = User(
            username=username,
            role='superadmin',
            is_staff=True,
            is_superuser=True,
            is_active_user=True,
            is_active=True
        )
        user.set_password(password) # Alphanumeric password hashing
        user.save()

        # 3. Direct Login (Issue JWT)
        refresh = RefreshToken.for_user(user)
        refresh['username'] = user.username
        refresh['role'] = 'admin' # Grants full admin privileges on the frontend

        return Response({
            'status': 'success',
            'venue_name': setting.venue_name,
            'access': str(refresh.access_token),
            'refresh': str(refresh),
            'user': {
                'id': user.id,
                'username': user.username,
                'role': 'admin'
            }
        })
