import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

import useAuthStore from './store/authStore';
import useVenueStore from './store/venueStore';

import Layout from './components/Layout';
import POS from './pages/POS';
import Tables from './pages/Tables';
import MySales from './pages/MySales';
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';
import Settings from './pages/Settings';

import AdminLayout from './pages/admin/AdminLayout';
import Dashboard from './pages/admin/Dashboard';
import Products from './pages/admin/Products';
import ProductDetailReport from './pages/admin/ProductDetailReport';
import Categories from './pages/admin/Categories';
import Kitchens from './pages/admin/Kitchens';
import ManageTables from './pages/admin/ManageTables';
import Inventory from './pages/admin/Inventory';
import HR from './pages/admin/HR';
import Accounting from './pages/admin/Accounting';
import Expenses from './pages/admin/Expenses';
import Reports from './pages/admin/Reports';

function ProtectedRoute({ children }) {
  const { token, isInitialized } = useAuthStore();
  const { isSetupCompleted } = useVenueStore();
  if (!isInitialized) return null;
  if (!isSetupCompleted) return <Navigate to="/onboarding" replace />;
  if (!token) return <Navigate to="/login" replace />;
  return children;
}

function AdminRoute({ children }) {
  const { user, token, isInitialized } = useAuthStore();
  const { isSetupCompleted } = useVenueStore();
  if (!isInitialized) return null;
  if (!isSetupCompleted) return <Navigate to="/onboarding" replace />;
  if (!token) return <Navigate to="/login" replace />;

  const canAccessAdmin = user?.role === 'superadmin' || user?.role === 'admin' || user?.role === 'manager' || user?.is_superuser === true;
  if (!canAccessAdmin) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  const { initializeAuth } = useAuthStore();
  const { isSetupCompleted, isCheckingSetup, fetchSetupStatus } = useVenueStore();

  useEffect(() => {
    initializeAuth();
    fetchSetupStatus();
  }, [initializeAuth, fetchSetupStatus]);

  if (isCheckingSetup) {
    return (
      <div className="h-screen w-screen bg-[#090807] flex items-center justify-center text-brand-orange font-mono text-sm">
        INITIALIZING TERMINAL...
      </div>
    );
  }

  // Pre-onboarding state: Every URL strictly redirects to /onboarding
  if (!isSetupCompleted) {
    return (
      <BrowserRouter>
        <Toaster position="top-right" />
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="*" element={<Navigate to="/onboarding" replace />} />
        </Routes>
      </BrowserRouter>
    );
  }

  // Post-onboarding state: Full application routes enabled
  return (
    <BrowserRouter>
      <Toaster position="top-right" />
      <Routes>
        {/* Onboarding complete: lock out /onboarding and send to login */}
        <Route path="/onboarding" element={<Navigate to="/login" replace />} />

        {/* Login Page */}
        <Route path="/login" element={<Login />} />

        {/* Authenticated POS & Floor App */}
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<POS />} />
          <Route path="tables" element={<Tables />} />
          <Route path="my-sales" element={<MySales />} />
          <Route path="settings" element={<Settings />} />

          {/* Admin Back-Office */}
          <Route
            path="admin"
            element={
              <AdminRoute>
                <AdminLayout />
              </AdminRoute>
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
    </BrowserRouter>
  );
}