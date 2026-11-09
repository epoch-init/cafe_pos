import { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import useAuthStore from './store/authStore';

// Layouts & Pages
import Layout from './components/Layout';
import Login from './pages/Login';
import POS from './pages/POS';

// Admin Pages
import AdminLayout from './pages/admin/AdminLayout';
import Dashboard from './pages/admin/Dashboard';
import Products from './pages/admin/Products';

// Temporary placeholders for incomplete admin routes
const ComingSoon = ({ title }) => <div className="p-10 text-center text-xl text-text-muted font-bold">{title} module coming in the next steps...</div>;

function ProtectedRoute({ children, adminOnly = false }) {
  const { user, token } = useAuthStore();

  if (!token) return <Navigate to="/login" replace />;
  if (adminOnly && user?.role !== 'admin') return <Navigate to="/" replace />;

  return children;
}

export default function App() {
  const initializeAuth = useAuthStore((state) => state.initializeAuth);

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  return (
    <Router>
      <Toaster position="bottom-right" toastOptions={{
        style: { background: '#161412', color: '#fff', border: '1px solid #f97316' }
      }} />
      <Routes>
        <Route path="/login" element={<Login />} />

        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          {/* Cashier Routes */}
          <Route path="/" element={<POS />} />
          <Route path="/tables" element={<ComingSoon title="Tables & Tabs" />} />

          {/* Admin Routes */}
          <Route path="/admin" element={<ProtectedRoute adminOnly={true}><AdminLayout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="products" element={<Products />} />
            <Route path="inventory" element={<ComingSoon title="Inventory" />} />
            <Route path="hr" element={<ComingSoon title="HR & Salaries" />} />
            <Route path="accounting" element={<ComingSoon title="Accounting Days" />} />
            <Route path="reports" element={<ComingSoon title="Reports" />} />
          </Route>
        </Route>
      </Routes>
    </Router>
  );
}