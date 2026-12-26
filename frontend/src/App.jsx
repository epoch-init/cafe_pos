import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

import useAuthStore from './store/authStore';
import useVenueStore from './store/venueStore';

// Main Frame & Layouts
import Layout from './components/Layout';
import AdminLayout from './pages/admin/AdminLayout';

// Public & Floor Pages
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';
import Tables from './pages/Tables';
import POS from './pages/POS';
import MySales from './pages/MySales';
import CashierSummary from './pages/CashierSummary';
import Settings from './pages/Settings';
import Changelog from './pages/Changelog';

// Admin Center Pages
import Dashboard from './pages/admin/Dashboard';
import Products from './pages/admin/Products';
import ProductDetailReport from './pages/admin/ProductDetailReport';
import Categories from './pages/admin/Categories';
import Kitchens from './pages/admin/Kitchens';
import ManageTables from './pages/admin/ManageTables';
import TableDetailReport from './pages/admin/TableDetailReport';
import Inventory from './pages/admin/Inventory';
import HR from './pages/admin/HR';
import Accounting from './pages/admin/Accounting';
import Expenses from './pages/admin/Expenses';
import Reports from './pages/admin/Reports';

function ProtectedRoute({ children, allowedRoles }) {
  const { user, token, isInitialized } = useAuthStore();
  const { isSetupCompleted, isCheckingSetup } = useVenueStore();

  if (isCheckingSetup) {
    return (
      <div className="h-screen w-screen bg-bg-main flex items-center justify-center font-mono text-sm text-brand-orange animate-pulse">
        Connecting to Zemen POS Terminal...
      </div>
    );
  }

  if (!isSetupCompleted) {
    return <Navigate to="/onboarding" replace />;
  }

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role) && !user.is_superuser) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default function App() {
  const fetchSetupStatus = useVenueStore((state) => state.fetchSetupStatus);
  const initializeAuth = useAuthStore((state) => state.initializeAuth);

  useEffect(() => {
    initializeAuth();
    fetchSetupStatus();
  }, [initializeAuth, fetchSetupStatus]);

  return (
    <>
      <Toaster
        position="top-center"
        toastOptions={{
          duration: 3200,
          style: {
            borderRadius: '16px',
            fontSize: '13px',
            fontWeight: 600,
            background: '#1c1917',
            color: '#f5f5f4',
            border: '1px solid rgba(255, 255, 255, 0.1)'
          }
        }}
      />

      <BrowserRouter>
        <Routes>
          {/* Public Authentication & Setup */}
          <Route path="/login" element={<Login />} />
          <Route path="/onboarding" element={<Onboarding />} />

          {/* Authenticated POS Terminal & Floor Routes */}
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="/" element={<Tables />} />
            <Route path="/tables" element={<Tables />} />
            <Route path="/pos" element={<POS />} />
            <Route path="/my-sales" element={<MySales />} />
            <Route path="/cashier" element={<CashierSummary />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/changelog" element={<Changelog />} />

            {/* Back-Office Administration Center */}
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="products" element={<Products />} />
              <Route path="products/:id" element={<ProductDetailReport />} />
              <Route path="categories" element={<Categories />} />
              <Route path="kitchens" element={<Kitchens />} />

              {/* Table Management & Table Order History Routes */}
              <Route path="floor" element={<ManageTables />} />
              <Route path="floor/:id" element={<TableDetailReport />} />
              <Route path="tables/:id" element={<TableDetailReport />} />

              <Route path="inventory" element={<Inventory />} />
              <Route path="hr" element={<HR />} />
              <Route path="accounting" element={<Accounting />} />
              <Route path="expenses" element={<Expenses />} />
              <Route path="reports" element={<Reports />} />
            </Route>
          </Route>

          {/* Catch-All */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </>
  );
}