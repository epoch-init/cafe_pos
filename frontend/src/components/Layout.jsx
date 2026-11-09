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

  const NavItem = ({ to, icon: Icon, active, onClick, className = "" }) => {
    const isActive = active || (to && location.pathname === to);
    return (
      <button
        onClick={onClick ? onClick : () => to && navigate(to)}
        className={`p-3 md:p-3 rounded-xl transition-all duration-200 flex items-center justify-center
          ${isActive
            ? 'bg-brand-orange text-white shadow-md md:shadow-lg shadow-brand-orange/30'
            : 'text-text-muted hover:bg-brand-orange-light hover:text-brand-orange'
          } ${className}`}
      >
        <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
      </button>
    );
  };

  return (
    <div className="h-[100dvh] w-screen flex flex-col md:flex-row bg-bg-main overflow-hidden">

      {/* Navigation Bar - Bottom on Mobile, Left on Desktop */}
      <nav className="order-last md:order-first w-full h-[65px] md:h-full md:w-[80px] bg-surface border-t md:border-t-0 md:border-r border-border-light flex flex-row md:flex-col items-center justify-around md:py-6 shrink-0 z-50">

        {/* Brand / Top Icon (Hidden on Mobile) */}
        <div className="hidden md:flex w-12 h-12 bg-border-light rounded-2xl items-center justify-center text-text-main font-bold text-xl mb-8">
          BL
        </div>

        {/* Primary Navigation (Center on mobile, top on desktop) */}
        <div className="flex flex-row md:flex-col gap-2 md:gap-4 flex-1 justify-center md:justify-start w-full md:w-auto px-2 md:px-0">
          <NavItem icon={PlusSquare} onClick={() => { }} className="hidden sm:flex" />
          <NavItem to="/" icon={MonitorSmartphone} />
          <NavItem to="/tables" icon={Coffee} />
          {user?.role === 'admin' && (
            <NavItem to="/admin" icon={LayoutDashboard} />
          )}
          <NavItem icon={Settings} active={false} className="md:hidden" />
        </div>

        {/* Bottom/Right Navigation */}
        <div className="hidden md:flex flex-col gap-4 items-center">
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
      <main className="flex-1 h-[calc(100dvh-65px)] md:h-full overflow-hidden flex bg-bg-main relative">
        <Outlet />
      </main>
    </div>
  );
}