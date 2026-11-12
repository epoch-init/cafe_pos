import pytest
from rest_framework.test import APIClient
from django.contrib.auth import get_user_model
from api.models import AccountingDay, Product, Category, Sale, SaleItem

User = get_user_model()

@pytest.fixture
def api_client():
    return APIClient()

@pytest.fixture
def setup_pos_data():
    # Create an admin user with a PIN
    admin_user = User.objects.create_superuser(username='admin', password='password')
    admin_user.pin = '1234'
    admin_user.save()

    # Open a shift
    shift = AccountingDay.objects.create(active_status=True)

    # Create a category and product
    category = Category.objects.create(name="Beer")
    product = Product.objects.create(
        name="Asmara Beer",
        category=category,
        price=50.00,
        cost_price=30.00,
        stock_quantity=100.00,
        shots_per_unit=1.00
    )

    return {
        'user': admin_user,
        'shift': shift,
        'product': product
    }

@pytest.mark.django_db
def test_successful_checkout(api_client, setup_pos_data):
    """Test that a checkout successfully deducts stock and logs the sale."""
    user = setup_pos_data['user']
    product = setup_pos_data['product']
    
    # Authenticate
    api_client.force_authenticate(user=user)

    payload = {
        "items": [
            {
                "product_id": product.id,
                "variant_id": 0,
                "name": product.name,
                "receipt_name": product.name,
                "qty": "2.00",
                "price": "50.00"
            }
        ],
        "table_id": None,
        "payment_method": "cash"
    }

    response = api_client.post('/api/pos/checkout/', payload, format='json')
    
    assert response.status_code == 200
    assert response.data['status'] == 'success'

    # Verify Database Changes
    sale = Sale.objects.get(id=response.data['sale_id'])
    assert sale.total == 100.00
    assert sale.total_cost == 60.00

    # Verify Stock Deduction (Started at 100, bought 2 -> Should be 98)
    product.refresh_from_db()
    assert product.stock_quantity == 98.00

@pytest.mark.django_db
def test_checkout_fails_without_active_shift(api_client, setup_pos_data):
    """Test that checkout is blocked if no accounting day is open."""
    user = setup_pos_data['user']
    shift = setup_pos_data['shift']
    
    # Close the shift
    shift.active_status = False
    shift.save()

    api_client.force_authenticate(user=user)

    payload = {
        "items": [{"product_id": setup_pos_data['product'].id, "name": "Test", "receipt_name": "Test", "qty": 1, "price": 50}],
    }

    response = api_client.post('/api/pos/checkout/', payload, format='json')
    
    assert response.status_code == 400
    assert "No active accounting day" in response.data['error']
