import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import useAuthStore from './store/authStore';
import useVenueStore from './store/venueStore';
import Layout from './components/Layout';

// Core screens: Tables is now the primary landing screen
import Tables from './pages/Tables';
import POS from './pages/POS';
import Login from './pages/Login';

// Code-split heavy routes to load on-demand
const MySales = lazy(() => import('./pages/MySales'));
const CashierSummary = lazy(() => import('./pages/CashierSummary'));
const Settings = lazy(() => import('./pages/Settings'));
const Onboarding = lazy(() => import('./pages/Onboarding'));

// Admin pages
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const Dashboard = lazy(() => import('./pages/admin/Dashboard'));
const Products = lazy(() => import('./pages/admin/Products'));
const ProductDetailReport = lazy(() => import('./pages/admin/ProductDetailReport'));
const Categories = lazy(() => import('./pages/admin/Categories'));
const Kitchens = lazy(() => import('./pages/admin/Kitchens'));
const ManageTables = lazy(() => import('./pages/admin/ManageTables'));
const Inventory = lazy(() => import('./pages/admin/Inventory'));
const HR = lazy(() => import('./pages/admin/HR'));
const Accounting = lazy(() => import('./pages/admin/Accounting'));
const Expenses = lazy(() => import('./pages/admin/Expenses'));
const Reports = lazy(() => import('./pages/admin/Reports'));

function LoadingFallback() {
  return (
    <div className="flex-1 h-full w-full flex items-center justify-center bg-bg-main text-brand-orange">
      <div className="flex flex-col items-center gap-2">
        <div className="w-8 h-8 border-3 border-brand-orange border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-mono font-bold tracking-wider">LOADING...</span>
      </div>
    </div>
  );
}

function ProtectedRoute({ children, allowedRoles }) {
  const { user, isInitialized } = useAuthStore();
  const { isSetupCompleted, isCheckingSetup } = useVenueStore();

  if (isCheckingSetup || !isInitialized) {
    return <LoadingFallback />;
  }

  if (!isSetupCompleted) {
    return <Navigate to="/setup" replace />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles) {
    const isSuper = user.is_superuser || user.role === 'superadmin';
    const hasRole = allowedRoles.includes(user.role);
    if (!isSuper && !hasRole) {
      return <Navigate to="/" replace />;
    }
  }

  return children;
}

export default function App() {
  const { initializeAuth } = useAuthStore();
  const { fetchSetupStatus } = useVenueStore();

  useEffect(() => {
    initializeAuth();
    fetchSetupStatus();
  }, [initializeAuth, fetchSetupStatus]);

  return (
    <BrowserRouter>
      <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/setup" element={<Onboarding />} />

          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            {/* Primary default view is now the Dining Floor & Tables */}
            <Route index element={<Tables />} />
            <Route path="tables" element={<Tables />} />
            <Route path="pos" element={<POS />} />
            <Route path="my-sales" element={<MySales />} />
            <Route
              path="cashier"
              element={
                <ProtectedRoute allowedRoles={['cashier', 'admin', 'manager', 'superadmin']}>
                  <CashierSummary />
                </ProtectedRoute>
              }
            />
            <Route path="settings" element={<Settings />} />

            <Route
              path="admin"
              element={
                <ProtectedRoute allowedRoles={['superadmin', 'admin', 'manager', 'cashier']}>
                  <AdminLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<Dashboard />} />
              <Route path="products" element={<Products />} />
              <Route path="products/:id" element={<ProductDetailReport />} />
              <Route path="categories" element={<Categories />} />
              <Route path="kitchens" element={<Kitchens />} />
              <Route path="floor" element={<ManageTables />} />
              <Route path="inventory" element={<Inventory />} />
              <Route path="hr" element={<HR />} />
              <Route path="accounting" element={<Accounting />} />
              <Route path="expenses" element={<Expenses />} />
              <Route path="reports" element={<Reports />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}