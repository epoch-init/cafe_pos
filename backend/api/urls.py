from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from api import views

router = DefaultRouter()
router.register(r'users', views.UserViewSet, basename='user') # NEW
router.register(r'categories', views.CategoryViewSet, basename='category')
router.register(r'products', views.ProductViewSet, basename='product')
router.register(r'product-variants', views.ProductVariantViewSet, basename='product-variant')
router.register(r'inventory', views.InventoryItemViewSet, basename='inventory')
router.register(r'inventory-mappings', views.InventoryMappingViewSet, basename='inventory-mapping')
router.register(r'employees', views.EmployeeViewSet, basename='employee')
router.register(r'salaries', views.SalaryViewSet, basename='salary')
router.register(r'salary-adjustments', views.SalaryAdjustmentViewSet, basename='salary-adjustment')
router.register(r'accounting-days', views.AccountingDayViewSet, basename='accounting-day')
router.register(r'expenses', views.ExpenseViewSet, basename='expense')
router.register(r'tables', views.TableViewSet, basename='table')
router.register(r'sales', views.SaleViewSet, basename='sale')

urlpatterns = [
    # Standard Auth
    path('auth/login/', views.CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    
    # New PIN Auth Endpoints
    path('auth/public-users/', views.PublicUserListView.as_view(), name='public_users'),
    path('auth/pin-login/', views.PinLoginView.as_view(), name='pin_login'),
    path('auth/verify-manager/', views.VerifyManagerPinView.as_view(), name='verify_manager'),
    
    # Custom POS Actions
    path('pos/checkout/', views.CheckoutAPIView.as_view(), name='pos-checkout'),
    path('pos/billiards/', views.BilliardsCheckoutAPIView.as_view(), name='pos-billiards'),
    path('pos/void/', views.VoidSaleAPIView.as_view(), name='pos-void'),
    
    # Reports
    path('reports/dashboard/', views.ReportDashboardView.as_view(), name='reports-dashboard'),
    
    path('', include(router.urls)),
]
