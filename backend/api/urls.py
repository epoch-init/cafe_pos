from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from api import views

# Set up the DRF Router
router = DefaultRouter()

# POS & Inventory Routes
router.register(r'categories', views.CategoryViewSet, basename='category')
router.register(r'products', views.ProductViewSet, basename='product')
router.register(r'product-variants', views.ProductVariantViewSet, basename='product-variant')
router.register(r'inventory', views.InventoryItemViewSet, basename='inventory')
router.register(r'inventory-mappings', views.InventoryMappingViewSet, basename='inventory-mapping')

# HR Routes
router.register(r'employees', views.EmployeeViewSet, basename='employee')
router.register(r'salaries', views.SalaryViewSet, basename='salary')
router.register(r'salary-adjustments', views.SalaryAdjustmentViewSet, basename='salary-adjustment')

# Accounting Routes
router.register(r'accounting-days', views.AccountingDayViewSet, basename='accounting-day')
router.register(r'expenses', views.ExpenseViewSet, basename='expense')

urlpatterns = [
    # Auth endpoints
    path('auth/login/', views.CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    
    # API endpoints
    path('', include(router.urls)),
]
