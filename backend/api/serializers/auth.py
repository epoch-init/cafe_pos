from rest_framework import serializers
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

User = get_user_model()

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'first_name', 'last_name', 'role', 'is_active_user', 'pin']
        extra_kwargs = {
            'pin': {'write_only': True}
        }

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        is_super = bool(user.is_superuser or user.role == 'superadmin')
        token['username'] = user.username
        token['role'] = 'superadmin' if is_super else user.role
        token['is_superuser'] = is_super
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        is_super = bool(self.user.is_superuser or self.user.role == 'superadmin')
        role = 'superadmin' if is_super else self.user.role
        data['user'] = {
            'id': self.user.id,
            'username': self.user.username,
            'role': role,
            'is_superuser': is_super,
        }
        return data
