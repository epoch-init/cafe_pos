from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView
from api import views

router = DefaultRouter()
router.register(r'kitchens', views.KitchenViewSet, basename='kitchen')
router.register(r'hr-users', views.HRUserViewSet, basename='hr-user')
router.register(r'categories', views.CategoryViewSet, basename='category')
router.register(r'products', views.ProductViewSet, basename='product')
router.register(r'product-variants', views.ProductVariantViewSet, basename='product-variant')
router.register(r'inventory', views.InventoryItemViewSet, basename='inventory')
router.register(r'inventory-transactions', views.StockTransactionViewSet, basename='inventory-transaction')
router.register(r'inventory-mappings', views.InventoryMappingViewSet, basename='inventory-mapping')
router.register(r'salaries', views.SalaryViewSet, basename='salary')
router.register(r'salary-adjustments', views.SalaryAdjustmentViewSet, basename='salary-adjustment')
router.register(r'accounting-days', views.AccountingDayViewSet, basename='accounting-day')
router.register(r'shift-schedules', views.ShiftScheduleViewSet, basename='shift-schedule')
router.register(r'expenses', views.ExpenseViewSet, basename='expense')
router.register(r'tables', views.TableViewSet, basename='table')
router.register(r'sales', views.SaleViewSet, basename='sale')

urlpatterns = [
    # System Setup / Onboarding & Super-Admin Configuration
    path('setup/status/', views.SetupStatusView.as_view(), name='setup-status'),
    path('setup/initialize/', views.SetupInitializeView.as_view(), name='setup-initialize'),
    path('setup/settings/', views.VenueSettingView.as_view(), name='venue-settings'),

    # DRM & Licensing Endpoints
    path('drm/status/', views.DRMStatusView.as_view(), name='drm-status'),
    path('drm/refresh-nonce/', views.DRMRefreshNonceView.as_view(), name='drm-refresh-nonce'),
    path('drm/activate/', views.DRMActivateView.as_view(), name='drm-activate'),

    # Hardware & Thermal Printer Endpoints
    path('printers/detect/', views.PrinterDetectView.as_view(), name='printer-detect'),
    path('printers/test-print/', views.PrinterTestPrintView.as_view(), name='printer-test-print'),
    path('printers/print-receipt/', views.DirectReceiptPrintView.as_view(), name='printer-print-receipt'),
    path('printers/print-kot/', views.DirectKotPrintView.as_view(), name='printer-print-kot'),
    path('printers/print-zreport/', views.DirectThermalZReportPrintView.as_view(), name='printer-print-zreport'),
    path('printers/print-cashout/', views.DirectCashoutPrintView.as_view(), name='printer-print-cashout'),
    path('printers/print-cashier-summary/', views.DirectCashierSummaryPrintView.as_view(), name='printer-print-cashier-summary'),

    # Auth endpoints
    path('auth/login/', views.CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/public-users/', views.PublicUserListView.as_view(), name='public_users'),
    path('auth/pin-login/', views.PinLoginView.as_view(), name='pin_login'),
    path('auth/verify-manager/', views.VerifyManagerPinView.as_view(), name='verify_manager'),
    path('auth/change-pin/', views.ChangePinView.as_view(), name='change_pin'),
    
    # Custom POS Actions
    path('pos/next-order-id/', views.NextOrderIdView.as_view(), name='pos-next-order-id'),
    path('pos/checkout/', views.CheckoutAPIView.as_view(), name='pos-checkout'),
    path('pos/walkin-queue/', views.WalkinQueueView.as_view(), name='pos-walkin-queue'),
    path('pos/settle-walkin/', views.SettleWalkinView.as_view(), name='pos-settle-walkin'),
    path('pos/billiards/', views.BilliardsCheckoutAPIView.as_view(), name='pos-billiards'),
    path('pos/void/', views.VoidSaleAPIView.as_view(), name='pos-void'),
    path('pos/my-sales/', views.MyShiftSalesView.as_view(), name='my-shift-sales'),
    path('pos/cashier-summary/', views.CashierShiftSummaryView.as_view(), name='pos-cashier-summary'),
    
    # Advanced Reports
    path('reports/dashboard/', views.ReportDashboardView.as_view(), name='reports-dashboard'),
    path('reports/z-report/<int:shift_id>/', views.ZReportView.as_view(), name='reports-zreport'),
    path('reports/bottle-equivalent/', views.BottleEquivalentView.as_view(), name='reports-bottle-equivalent'),
    path('reports/staff-performance/', views.StaffPerformanceView.as_view(), name='reports-staff-performance'),
    
    path('', include(router.urls)),
]
