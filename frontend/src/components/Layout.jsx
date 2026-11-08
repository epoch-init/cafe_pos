import { Outlet, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useAuthStore from '../store/authStore';
import { LogOut, Globe, LayoutDashboard, MonitorSmartphone } from 'lucide-react';

export default function Layout() {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'ti' : 'en';
    i18n.changeLanguage(newLang);
    localStorage.setItem('lang', newLang);
  };

  return (
    <div className="min-h-screen flex flex-col bg-bar-bg text-bar-cream">
      {/* Header */}
      <header className="h-[72px] flex items-center justify-between px-5 bg-gradient-to-r from-[#1f1612] to-[#281d16] shadow-lg border-b border-white/5 shrink-0">

        {/* Left: Brand */}
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-bar-wood to-bar-leather flex items-center justify-center text-white font-serif text-xl shadow-[0_8px_36px_rgba(212,175,55,0.08)]">
            BL
          </div>
          <div>
            <div className="font-serif text-lg text-bar-gold">{t('bar_title')}</div>
            <div className="text-xs text-bar-muted -mt-1">{t('subtitle')}</div>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-4">
          <button
            onClick={toggleLanguage}
            className="flex items-center gap-2 bg-bar-gold/10 border border-bar-gold text-bar-gold px-3 py-1.5 rounded-lg text-sm font-semibold hover:bg-bar-gold/25 transition"
          >
            <Globe size={16} /> {i18n.language === 'en' ? 'ትግርኛ' : 'English'}
          </button>

          {user?.role === 'admin' && (
            <Link to="/admin" className="flex items-center gap-2 bg-bar-gold/10 border border-bar-gold text-bar-gold px-3 py-1.5 rounded-lg text-sm font-semibold hover:bg-bar-gold/25 transition">
              <LayoutDashboard size={16} /> {t('admin')}
            </Link>
          )}

          <Link to="/" className="flex items-center gap-2 bg-bar-gold/10 border border-bar-gold text-bar-gold px-3 py-1.5 rounded-lg text-sm font-semibold hover:bg-bar-gold/25 transition">
            <MonitorSmartphone size={16} /> POS
          </Link>

          <div className="hidden sm:block text-xs text-bar-muted text-right">
            <div>{t('cashier')}: <strong className="text-white">{user?.username}</strong></div>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 bg-bar-danger/80 border border-bar-danger text-white px-3 py-1.5 rounded-lg text-sm font-semibold hover:bg-bar-danger transition shadow-md"
          >
            <LogOut size={16} /> <span className="hidden sm:inline">{t('logout')}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden flex">
        <Outlet />
      </main>
    </div>
  );
}