import { useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '../store/authStore';
import useThemeStore from '../store/themeStore';
import useVenueStore from '../store/venueStore';
import useChangelogStore from '../store/changelogStore';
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
  const hasUnreadChangelog = useChangelogStore((state) => state.hasUnread());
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

  const NavItem = ({ to, icon: Icon, active, onClick, className = "", title = "", hasBadge = false }) => {
    const isActive = active || (to && (location.pathname === to || (to === '/' && location.pathname === '/tables')));
    return (
      <button
        onClick={onClick ? onClick : () => to && navigate(to)}
        title={title}
        aria-label={title}
        className={`p-2.5 md:p-3 rounded-xl transition-all duration-200 flex items-center justify-center shrink-0 relative
          ${isActive
            ? 'bg-brand-orange text-white shadow-md md:shadow-lg shadow-brand-orange/30'
            : 'text-text-muted hover:bg-brand-orange-light hover:text-brand-orange'
          } ${className}`}
      >
        <Icon size={20} className="md:w-6 md:h-6" strokeWidth={isActive ? 2.5 : 2} />
        {hasBadge && (
          <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-surface animate-pulse" />
        )}
      </button>
    );
  };

  const venueInitials = (venueName || 'ZP').substring(0, 2).toUpperCase();

  const isCashier = user?.role === 'cashier';
  const canAccessAdmin = ['superadmin', 'admin', 'manager', 'cashier'].includes(user?.role) || user?.is_superuser === true;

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

      <nav className="order-last md:order-first w-full h-[64px] md:h-full md:w-[80px] bg-surface border-t md:border-t-0 md:border-r border-border-light flex flex-row md:flex-col items-center justify-between px-2.5 md:px-0 md:py-6 shrink-0 z-50 transition-colors shadow-lg md:shadow-none">

        {/* Dynamic Venue Initials (Desktop only) */}
        <div className="hidden md:flex w-12 h-12 bg-border-light rounded-2xl items-center justify-center text-text-main font-bold text-xl mb-8 shrink-0">
          {venueInitials}
        </div>

        {/* Primary Navigation: Floor & Tables is the first action */}
        <div className="flex-1 flex flex-row md:flex-col items-center gap-1 sm:gap-2 md:gap-4 overflow-x-auto md:overflow-visible hide-scrollbar py-1 md:py-0 w-full md:w-auto px-1 md:px-0">
          {isCashier ? (
            <>
              <NavItem to="/cashier" icon={Banknote} title={t('cashier_console')} />
              <NavItem to="/admin" icon={LayoutDashboard} title={t('admin_center')} />
            </>
          ) : (
            <>
              <NavItem to="/" icon={Coffee} title={t('dining_floor')} />
              <NavItem to="/pos" icon={MonitorSmartphone} title={t('pos_terminal')} />
              <NavItem to="/my-sales" icon={Receipt} title={t('my_sales')} />
              {canAccessAdmin && (
                <NavItem to="/admin" icon={LayoutDashboard} title={t('admin_center')} />
              )}
            </>
          )}

          {/* Utility items displayed inline on mobile */}
          <div className="flex md:hidden items-center gap-1 sm:gap-2">
            <div className="w-px h-6 bg-border-light shrink-0 mx-0.5" />
            <NavItem icon={theme === 'dark' ? Sun : Moon} onClick={toggleTheme} active={false} title={t('toggle_theme')} />
            <NavItem icon={Globe} onClick={toggleLanguage} active={false} title={t('switch_language')} />
            <NavItem to="/changelog" icon={Sparkles} active={location.pathname === '/changelog'} title={t('changelog') || "What's New"} hasBadge={hasUnreadChangelog} />
            <NavItem to="/settings" icon={Settings} active={false} title={t('settings')} />
          </div>
        </div>

        {/* Mobile Pinned User Badge & Quick Logout */}
        <div className="flex md:hidden items-center gap-1.5 shrink-0 pl-1.5 border-l border-border-light">
          <div
            onClick={() => navigate('/settings')}
            className="w-9 h-9 rounded-full bg-brand-orange-light flex items-center justify-center text-brand-orange font-bold text-xs uppercase shadow-sm border border-brand-orange/20 relative cursor-pointer shrink-0"
            title={`${user?.username || 'Staff'} (${roleInfo.label})`}
          >
            {user?.username?.charAt(0) || 'U'}
            <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-surface border border-border-light flex items-center justify-center">
              <RoleIcon size={8} className={roleInfo.color} />
            </span>
          </div>

          <button
            onClick={handleLogout}
            className="p-2 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white border border-red-500/20 active:scale-95 transition-all flex items-center justify-center shrink-0 shadow-sm"
            title={t('logout')}
            aria-label={t('logout')}
          >
            <LogOut size={18} />
          </button>
        </div>

        {/* Desktop Bottom Navigation */}
        <div className="hidden md:flex flex-col gap-4 items-center shrink-0">
          <NavItem icon={theme === 'dark' ? Sun : Moon} onClick={toggleTheme} active={false} title={t('toggle_theme')} />
          <NavItem icon={Globe} onClick={toggleLanguage} active={false} title={t('switch_language')} />
          <NavItem to="/changelog" icon={Sparkles} active={location.pathname === '/changelog'} title={t('changelog') || "What's New"} hasBadge={hasUnreadChangelog} />
          <NavItem to="/settings" icon={Settings} title={t('settings')} />

          <div
            onClick={() => navigate('/settings')}
            className="w-10 h-10 rounded-full bg-brand-orange-light flex items-center justify-center text-brand-orange font-bold uppercase mt-2 shadow-sm border border-brand-orange/20 relative group cursor-pointer shrink-0"
            title={`${user?.username || 'Staff'} (${roleInfo.label})`}
          >
            {user?.username?.charAt(0) || 'U'}
            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-surface border border-border-light flex items-center justify-center text-[10px]">
              <RoleIcon size={10} className={roleInfo.color} />
            </span>
          </div>

          <button
            onClick={handleLogout}
            className="text-text-muted hover:text-red-500 hover:bg-red-500/10 rounded-xl transition-all mt-2 p-2.5 flex items-center justify-center"
            title={t('logout')}
            aria-label={t('logout')}
          >
            <LogOut size={22} />
          </button>
        </div>
      </nav>

      <main className="flex-1 min-h-0 min-w-0 overflow-hidden flex bg-bg-main relative">
        <Outlet />
      </main>
    </div>
  );
}