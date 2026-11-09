import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '../store/authStore';
import {
  LogOut,
  LayoutDashboard,
  MonitorSmartphone,
  Coffee,
  Globe,
  Settings,
  PlusSquare
} from 'lucide-react';

export default function Layout() {
  const { i18n } = useTranslation();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'ti' : 'en';
    i18n.changeLanguage(newLang);
    localStorage.setItem('lang', newLang);
  };

  const NavItem = ({ to, icon: Icon, active, onClick }) => {
    const isActive = active || location.pathname === to;
    return (
      <button
        onClick={onClick ? onClick : () => navigate(to)}
        className={`p-3 rounded-xl transition-all duration-200 flex items-center justify-center
          ${isActive
            ? 'bg-brand-orange text-white shadow-lg shadow-brand-orange/30'
            : 'text-text-muted hover:bg-brand-orange-light hover:text-brand-orange'
          }`}
      >
        <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
      </button>
    );
  };

  return (
    <div className="h-screen w-screen flex bg-bg-main overflow-hidden">

      {/* Left Vertical Navigation Bar */}
      <nav className="w-20 bg-surface border-r border-border-light flex flex-col items-center py-6 shrink-0 z-10">

        {/* Brand / Top Icon */}
        <div className="w-12 h-12 bg-border-light rounded-2xl flex items-center justify-center text-text-main font-bold text-xl mb-8">
          BL
        </div>

        {/* Primary Navigation */}
        <div className="flex flex-col gap-4 flex-1">
          <NavItem icon={PlusSquare} onClick={() => { /* Placeholder for New Order */ }} />
          <NavItem to="/" icon={MonitorSmartphone} />
          <NavItem to="/tables" icon={Coffee} />
          {user?.role === 'admin' && (
            <NavItem to="/admin" icon={LayoutDashboard} />
          )}
        </div>

        {/* Bottom Navigation */}
        <div className="flex flex-col gap-4">
          <NavItem icon={Globe} onClick={toggleLanguage} active={false} />
          <NavItem icon={Settings} active={false} />
          <div className="w-10 h-10 rounded-full bg-brand-orange-light flex items-center justify-center text-brand-orange font-bold uppercase mt-2 shadow-sm border border-brand-orange/20">
            {user?.username?.charAt(0) || 'U'}
          </div>
          <button onClick={handleLogout} className="text-text-muted hover:text-red-500 transition-colors mt-2 p-2">
            <LogOut size={22} />
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 h-full overflow-hidden flex bg-bg-main">
        <Outlet />
      </main>
    </div>
  );
}