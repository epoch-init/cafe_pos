import { useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '../store/authStore';
import useThemeStore from '../store/themeStore';
import useVenueStore from '../store/venueStore';
import {
  LogOut,
  LayoutDashboard,
  MonitorSmartphone,
  Coffee,
  Globe,
  Settings,
  Sun,
  Moon,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  UserCheck,
  Receipt,
  Banknote
} from 'lucide-react';

export default function Layout() {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuthStore();
  const { theme, toggleTheme, initTheme } = useThemeStore();
  const venueName = useVenueStore((state) => state.venueName);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'ti' : 'en';
    i18n.changeLanguage(newLang);
    localStorage.setItem('lang', newLang);
  };

  const NavItem = ({ to, icon: Icon, active, onClick, className = "", title = "" }) => {
    const isActive = active || (to && location.pathname === to);
    return (
      <button
        onClick={onClick ? onClick : () => to && navigate(to)}
        title={title}
        className={`p-3 rounded-xl transition-all duration-200 flex items-center justify-center
          ${isActive
            ? 'bg-brand-orange text-white shadow-md md:shadow-lg shadow-brand-orange/30'
            : 'text-text-muted hover:bg-brand-orange-light hover:text-brand-orange'
          } ${className}`}
      >
        <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
      </button>
    );
  };

  const venueInitials = (venueName || 'ZP').substring(0, 2).toUpperCase();

  const isCashier = user?.role === 'cashier';
  const canAccessAdmin = user?.role === 'superadmin' || user?.role === 'admin' || user?.role === 'manager' || user?.is_superuser === true;

  const roleConfigs = {
    superadmin: { label: 'Super Admin', icon: ShieldCheck, color: 'text-purple-500' },
    admin: { label: 'Admin', icon: ShieldCheck, color: 'text-amber-500' },
    manager: { label: 'Manager', icon: Sparkles, color: 'text-orange-500' },
    waitstaff: { label: 'Waitstaff', icon: UtensilsCrossed, color: 'text-emerald-500' },
    cashier: { label: 'Cashier', icon: UserCheck, color: 'text-sky-500' }
  };
  const roleInfo = roleConfigs[user?.role] || { label: user?.role || 'Staff', icon: UserCheck, color: 'text-stone-400' };
  const RoleIcon = roleInfo.icon;

  return (
    <div className="h-[100dvh] w-screen flex flex-col md:flex-row bg-bg-main overflow-hidden">

      <nav className="order-last md:order-first w-full h-[65px] md:h-full md:w-[80px] bg-surface border-t md:border-t-0 md:border-r border-border-light flex flex-row md:flex-col items-center justify-around md:py-6 shrink-0 z-50 transition-colors">

        {/* Dynamic Venue Initials */}
        <div className="hidden md:flex w-12 h-12 bg-border-light rounded-2xl items-center justify-center text-text-main font-bold text-xl mb-8">
          {venueInitials}
        </div>

        {/* Primary Navigation */}
        <div className="flex flex-row md:flex-col gap-2 md:gap-4 flex-1 justify-center md:justify-start w-full md:w-auto px-2 md:px-0">
          {isCashier ? (
            /* Cashier sees exclusively the Cashier Console (no selling or table tabs) */
            <NavItem to="/cashier" icon={Banknote} title="Cashier Console" />
          ) : (
            /* Waitstaff, Managers, and Admins see floor and sales operations */
            <>
              <NavItem to="/" icon={MonitorSmartphone} title={t('pos_terminal')} />
              <NavItem to="/tables" icon={Coffee} title={t('dining_floor')} />
              <NavItem to="/my-sales" icon={Receipt} title={t('my_sales')} />
            </>
          )}

          {canAccessAdmin && (
            <NavItem to="/admin" icon={LayoutDashboard} title={t('admin_center')} />
          )}

          <NavItem icon={theme === 'dark' ? Sun : Moon} onClick={toggleTheme} active={false} className="md:hidden" title={t('toggle_theme')} />
          <NavItem to="/settings" icon={Settings} active={false} className="md:hidden" title={t('settings')} />
        </div>

        {/* Bottom Navigation */}
        <div className="hidden md:flex flex-col gap-4 items-center">
          <NavItem icon={theme === 'dark' ? Sun : Moon} onClick={toggleTheme} active={false} title={t('toggle_theme')} />
          <NavItem icon={Globe} onClick={toggleLanguage} active={false} title={t('switch_language')} />
          <NavItem to="/settings" icon={Settings} title={t('settings')} />

          {/* User Profile Avatar with Role Indicator */}
          <div
            className="w-10 h-10 rounded-full bg-brand-orange-light flex items-center justify-center text-brand-orange font-bold uppercase mt-2 shadow-sm border border-brand-orange/20 relative group cursor-pointer"
            title={`${user?.username || 'Staff'} (${roleInfo.label})`}
          >
            {user?.username?.charAt(0) || 'U'}
            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-surface border border-border-light flex items-center justify-center text-[10px]">
              <RoleIcon size={10} className={roleInfo.color} />
            </span>
          </div>

          <button onClick={handleLogout} className="text-text-muted hover:text-red-500 transition-colors mt-2 p-2" title={t('logout')}>
            <LogOut size={22} />
          </button>
        </div>
      </nav>

      <main className="flex-1 h-[calc(100dvh-65px)] md:h-full overflow-hidden flex bg-bg-main relative">
        <Outlet />
      </main>
    </div>
  );
}