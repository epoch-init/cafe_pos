import pytest
from rest_framework.test import APIRequestFactory, APIClient
from django.contrib.auth import get_user_model
from api.permissions import IsSuperAdminUser, IsSuperAdminOrReadOnly, IsAdminUserRole, IsCashierOrAdmin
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

    def test_super_admin_can_perform_all_crud(self, client):
        """Super-admin can do whatever they want: create, update, delete products, shifts, expenses."""
        superadmin = User.objects.create_user(username='super_boss', role='superadmin', password='password123')
        client.force_authenticate(user=superadmin)

        # 1. Create Category
        res_cat = client.post('/api/categories/', {'name': 'Wine', 'active': True}, format='json')
        assert res_cat.status_code == 201
        cat_id = res_cat.data['id']

        # 2. Create Product
        prod_payload = {'name': 'Red Wine', 'category': cat_id, 'price': '120.00', 'cost_price': '60.00'}
        res_prod = client.post('/api/products/', prod_payload, format='json')
        assert res_prod.status_code == 201
        prod_id = res_prod.data['id']

        # 3. Update Product
        res_update = client.patch(f'/api/products/{prod_id}/', {'price': '130.00'}, format='json')
        assert res_update.status_code == 200

        # 4. Delete Product
        res_del = client.delete(f'/api/products/{prod_id}/')
        assert res_del.status_code == 204

        # 5. Create Shift Schedule (Overnight 20:00 to 02:00 with end_day_offset=1)
        res_sched = client.post('/api/shift-schedules/', {
            'name': 'Night Shift',
            'start_time': '20:00:00',
            'end_time': '02:00:00',
            'end_day_offset': 1,
            'is_active': True
        }, format='json')
        assert res_sched.status_code == 201

    def test_admin_can_view_reports_and_inspect_data_but_cannot_perform_crud(self, client):
        """Admin can view all reports, but is strictly blocked with 403 on all CRUD operations."""
        admin = User.objects.create_user(username='admin_viewer', role='admin', password='password123')
        cat = Category.objects.create(name='Beers')
        prod = Product.objects.create(name='Draft Beer', category=cat, price=50.00)

        client.force_authenticate(user=admin)

        # Admin CAN view reports
        assert client.get('/api/reports/dashboard/').status_code == 200
        assert client.get('/api/reports/bottle-equivalent/').status_code == 200
        assert client.get('/api/reports/staff-performance/').status_code == 200

        # Admin CAN inspect existing records (read-only)
        assert client.get('/api/products/').status_code == 200
        assert client.get('/api/categories/').status_code == 200
        assert client.get('/api/accounting-days/').status_code == 200

        # Admin CANNOT perform CRUD (blocked with 403 Forbidden)
        assert client.post('/api/products/', {'name': 'Blocked Beer', 'price': 50}, format='json').status_code == 403
        assert client.patch(f'/api/products/{prod.id}/', {'price': 99}, format='json').status_code == 403
        assert client.delete(f'/api/products/{prod.id}/').status_code == 403
        assert client.post('/api/categories/', {'name': 'Blocked Cat'}, format='json').status_code == 403
        assert client.post('/api/shift-schedules/', {'name': 'Blocked Shift', 'start_time': '08:00', 'end_time': '16:00'}, format='json').status_code == 403
        assert client.post('/api/hr-users/', {'username': 'new_guy', 'role': 'cashier'}, format='json').status_code == 403
