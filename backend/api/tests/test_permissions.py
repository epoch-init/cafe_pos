import pytest
from rest_framework.test import APIRequestFactory, APIClient
from django.contrib.auth import get_user_model
from django.contrib import admin
from api.permissions import (
    IsStrictSuperAdminUser, IsSuperAdminUser, IsSuperAdminOrReadOnly,
    IsProductAndStaffManager, IsAdminUserRole, IsCashierOrAdmin
)
from api.models import Category, Product, ShiftSchedule, Expense, Sale

User = get_user_model()

@pytest.fixture
def factory():
    return APIRequestFactory()

@pytest.fixture
def client():
    return APIClient()

@pytest.mark.django_db
class TestPermissionsSuite:

    def test_is_strict_super_admin_user_allows_only_superadmin(self, factory):
        perm = IsStrictSuperAdminUser()
        request = factory.get('/')

        request.user = None
        assert perm.has_permission(request, None) is False

        cashier = User.objects.create_user(username='cashier_1', role='cashier')
        request.user = cashier
        assert perm.has_permission(request, None) is False

        admin_user = User.objects.create_user(username='admin_1', role='admin')
        request.user = admin_user
        # Standard admin is strictly forbidden from super-admin operations
        assert perm.has_permission(request, None) is False

        superadmin = User.objects.create_user(username='super_1', role='superadmin')
        request.user = superadmin
        assert perm.has_permission(request, None) is True

        superuser = User.objects.create_superuser(username='root_1', password='password123')
        request.user = superuser
        assert perm.has_permission(request, None) is True

    def test_is_super_admin_user_allows_admin_and_superadmin(self, factory):
        perm = IsSuperAdminUser()
        request = factory.get('/')

        request.user = None
        assert perm.has_permission(request, None) is False

        cashier = User.objects.create_user(username='cashier_1', role='cashier')
        request.user = cashier
        assert perm.has_permission(request, None) is False

        admin_user = User.objects.create_user(username='admin_1', role='admin')
        request.user = admin_user
        assert perm.has_permission(request, None) is True

        superadmin = User.objects.create_user(username='super_1', role='superadmin')
        request.user = superadmin
        assert perm.has_permission(request, None) is True

    def test_cashier_can_perform_crud_on_products_and_staff(self, client):
        """Cashiers can create, edit, and delete products, categories, and staff accounts."""
        cashier = User.objects.create_user(username='cashier_operator', role='cashier', password='password123')
        client.force_authenticate(user=cashier)

        # 1. Cashier creates Category
        res_cat = client.post('/api/categories/', {'name': 'Mocktails', 'active': True}, format='json')
        assert res_cat.status_code == 201
        cat_id = res_cat.data['id']

        # 2. Cashier creates Product
        prod_payload = {'name': 'Virgin Mojito', 'category': cat_id, 'price': '65.00', 'cost_price': '25.00'}
        res_prod = client.post('/api/products/', prod_payload, format='json')
        assert res_prod.status_code == 201
        prod_id = res_prod.data['id']

        # 3. Cashier updates Product
        res_update = client.patch(f'/api/products/{prod_id}/', {'price': '70.00'}, format='json')
        assert res_update.status_code == 200

        # 4. Cashier onboards new staff member via HR
        staff_payload = {'username': 'new_waiter_ted', 'role': 'waitstaff', 'is_active_user': True}
        res_hr = client.post('/api/hr-users/', staff_payload, format='json')
        assert res_hr.status_code == 201

        # 5. Cashier is restricted from shift schedules and expenses
        res_sched = client.post('/api/shift-schedules/', {'name': 'Forbidden', 'start_time': '08:00', 'end_time': '16:00'}, format='json')
        assert res_sched.status_code == 403

    def test_admin_has_same_privileges_as_superadmin_in_app(self, client):
        """Admin has full CRUD over products, categories, shifts, HR, and expenses."""
        admin_user = User.objects.create_user(username='admin_boss', role='admin', password='password123')
        client.force_authenticate(user=admin_user)

        res_cat = client.post('/api/categories/', {'name': 'Spirits', 'active': True}, format='json')
        assert res_cat.status_code == 201

        res_prod = client.post('/api/products/', {'name': 'Whisky', 'price': '100.00'}, format='json')
        assert res_prod.status_code == 201

        res_sched = client.post('/api/shift-schedules/', {
            'name': 'Day Schedule', 'start_time': '08:00:00', 'end_time': '16:00:00', 'end_day_offset': 0, 'is_active': True
        }, format='json')
        assert res_sched.status_code == 201

        res_staff = client.post('/api/hr-users/', {'username': 'waiter_alice', 'role': 'waitstaff'}, format='json')
        assert res_staff.status_code == 201

    def test_admin_is_strictly_blocked_from_django_admin_panel(self, factory):
        """Admin role cannot log into the Django Admin portal (/admin/). Only superadmin/superuser allowed."""
        admin_user = User.objects.create_user(username='admin_worker', role='admin', is_staff=True)
        super_user = User.objects.create_user(username='master_owner', role='superadmin', is_staff=True)

        req_admin = factory.get('/admin/')
        req_admin.user = admin_user
        # Rejection for admin role
        assert admin.site.has_permission(req_admin) is False

        req_super = factory.get('/admin/')
        req_super.user = super_user
        # Granted for superadmin
        assert admin.site.has_permission(req_super) is True
