import pytest
from rest_framework.test import APIRequestFactory
from django.contrib.auth import get_user_model
from api.permissions import IsAdminUserRole, IsCashierOrAdmin

User = get_user_model()

@pytest.fixture
def factory():
    return APIRequestFactory()

@pytest.mark.django_db
class TestPermissionsSuite:

    def test_is_admin_user_role(self, factory):
        perm = IsAdminUserRole()
        request = factory.get('/')

        request.user = None
        assert perm.has_permission(request, None) is False

        cashier = User.objects.create_user(username='c1', role='cashier')
        request.user = cashier
        assert perm.has_permission(request, None) is False

        admin = User.objects.create_user(username='a1', role='admin')
        request.user = admin
        assert perm.has_permission(request, None) is True

        super_cashier = User.objects.create_superuser(username='sc', password='123', role='cashier')
        request.user = super_cashier
        assert perm.has_permission(request, None) is True

    def test_is_cashier_or_admin(self, factory):
        perm = IsCashierOrAdmin()
        request = factory.get('/')

        request.user = None
        assert perm.has_permission(request, None) is False

        # Strictly the 4 valid user classes
        for role in ['cashier', 'waitstaff', 'manager', 'admin']:
            staff = User.objects.create_user(username=f'u_{role}', role=role)
            request.user = staff
            assert perm.has_permission(request, None) is True

        intruder = User.objects.create_user(username='guest', role='other')
        request.user = intruder
        assert perm.has_permission(request, None) is False
