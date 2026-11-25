import pytest
from rest_framework.test import APIRequestFactory, APIClient
from django.contrib.auth import get_user_model
from api.permissions import IsSuperAdminUser, IsSuperAdminOrReadOnly, IsAdminUserRole, IsCashierOrAdmin
from api.models import Category, Product

User = get_user_model()

@pytest.fixture
def factory():
    return APIRequestFactory()

@pytest.fixture
def client():
    return APIClient()

@pytest.mark.django_db
class TestPermissionsSuite:

    def test_is_super_admin_user(self, factory):
        perm = IsSuperAdminUser()
        request = factory.get('/')

        request.user = None
        assert perm.has_permission(request, None) is False

        cashier = User.objects.create_user(username='cashier_1', role='cashier')
        request.user = cashier
        assert perm.has_permission(request, None) is False

        admin = User.objects.create_user(username='admin_1', role='admin')
        request.user = admin
        assert perm.has_permission(request, None) is False

        superadmin = User.objects.create_user(username='super_1', role='superadmin')
        request.user = superadmin
        assert perm.has_permission(request, None) is True

        superuser = User.objects.create_superuser(username='root_1', password='password123')
        request.user = superuser
        assert perm.has_permission(request, None) is True

    def test_is_super_admin_or_read_only(self, factory):
        perm = IsSuperAdminOrReadOnly()

        admin = User.objects.create_user(username='admin_reader', role='admin')
        superadmin = User.objects.create_user(username='super_writer', role='superadmin')
        cashier = User.objects.create_user(username='cashier_denied', role='cashier')

        # Admin can READ (GET)
        get_req = factory.get('/')
        get_req.user = admin
        assert perm.has_permission(get_req, None) is True

        # Admin CANNOT WRITE/CREATE (POST)
        post_req = factory.post('/')
        post_req.user = admin
        assert perm.has_permission(post_req, None) is False

        # Admin CANNOT DELETE
        del_req = factory.delete('/')
        del_req.user = admin
        assert perm.has_permission(del_req, None) is False

        # Super-admin can both READ and WRITE
        get_req.user = superadmin
        assert perm.has_permission(get_req, None) is True
        post_req.user = superadmin
        assert perm.has_permission(post_req, None) is True

        # Cashier is denied both READ and WRITE
        get_req.user = cashier
        assert perm.has_permission(get_req, None) is False
        post_req.user = cashier
        assert perm.has_permission(post_req, None) is False

    def test_admin_can_view_reports_but_cannot_perform_crud(self, client):
        """Admin can view reports and products, but cannot create or mutate products."""
        admin = User.objects.create_user(username='admin_inspector', role='admin', password='password123')
        superadmin = User.objects.create_user(username='super_creator', role='superadmin', password='password123')
        cat = Category.objects.create(name='Beers')

        # Admin can view dashboard report
        client.force_authenticate(user=admin)
        res_report = client.get('/api/reports/dashboard/')
        assert res_report.status_code == 200

        # Admin can view products
        res_list = client.get('/api/products/')
        assert res_list.status_code == 200

        # Admin is REJECTED when attempting product CRUD
        payload = {'name': 'New Beer', 'category': cat.id, 'price': '60.00', 'cost_price': '30.00'}
        res_denied = client.post('/api/products/', payload, format='json')
        assert res_denied.status_code == 403

        # Super-admin is ALLOWED to perform CRUD
        client.force_authenticate(user=superadmin)
        res_created = client.post('/api/products/', payload, format='json')
        assert res_created.status_code == 201
    