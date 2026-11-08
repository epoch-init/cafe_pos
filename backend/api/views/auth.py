from rest_framework_simplejwt.views import TokenObtainPairView
from api.serializers import CustomTokenObtainPairSerializer

class CustomTokenObtainPairView(TokenObtainPairView):
    """
    Endpoint that handles login and returns the JWT access/refresh tokens.
    """
    serializer_class = CustomTokenObtainPairSerializer
