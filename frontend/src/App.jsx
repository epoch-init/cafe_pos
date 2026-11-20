import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import useAuthStore from './store/authStore';
import useVenueStore from './store/venueStore';

// Layouts & Pages
import Layout from './components/Layout';
import Login from './pages/Login';
import POS from './pages/POS';
import Tables from './pages/Tables';
import Settings from './pages/Settings';
import Onboarding from './pages/Onboarding'; // NEW

// Admin Pages
import AdminLayout from './pages/admin/AdminLayout';
import Dashboard from './pages/admin/Dashboard';
import Products from './pages/admin/Products';
import Categories from './pages/admin/Categories';
import Kitchens from './pages/admin/Kitchens';
import ManageTables from './pages/admin/ManageTables';
import Inventory from './pages/admin/Inventory';
import HR from './pages/admin/HR';
import Accounting from './pages/admin/Accounting';
import Expenses from './pages/admin/Expenses';
import Reports from './pages/admin/Reports';

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, token, isInitialized } = useAuthStore();
  const { isSetupCompleted, isCheckingSetup } = useVenueStore();

  if (!isInitialized || isCheckingSetup) {
    return (
      <div className="h-[100dvh] w-screen flex items-center justify-center bg-[#090807] text-brand-orange font-bold text-xl">
        Loading Terminal...
      </div>
    );
  }

  // Force setup onboarding if first run
  if (!isSetupCompleted) {
    return <Navigate to="/onboarding" replace />;
  }

  if (!token) return <Navigate to="/login" replace />;
  if (adminOnly && user?.role !== 'admin') return <Navigate to="/" replace />;

  return children;
}

export default function App() {
  const initializeAuth = useAuthStore((state) => state.initializeAuth);
  const fetchSetupStatus = useVenueStore((state) => state.fetchSetupStatus);

  useEffect(() => {
    initializeAuth();
    fetchSetupStatus();
  }, [initializeAuth, fetchSetupStatus]);

  return (
    <Router>
      <Toaster position="bottom-right" toastOptions={{
        style: { background: '#161412', color: '#fff', border: '1px solid #f97316' }
      }} />
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/login" element={<Login />} />

        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route path="/" element={<POS />} />
          <Route path="/tables" element={<Tables />} />
          <Route path="/settings" element={<Settings />} />

          <Route path="/admin" element={<ProtectedRoute adminOnly={true}><AdminLayout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<Products />} />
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
      </Routes>
    </Router>
  );
}