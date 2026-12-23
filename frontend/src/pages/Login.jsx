import { useState, useEffect, useMemo, memo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Delete,
  ArrowLeft,
  Search,
  Clock,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  UserCheck,
  Layers,
  Sun,
  Moon,
  KeyRound,
  X,
  LogIn,
  QrCode,
  Smartphone,
  Copy,
  Check
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import useThemeStore from '../store/themeStore';
import useVenueStore from '../store/venueStore';
import { generateQrSvg } from '../lib/qrGenerator';

const ClockHUD = memo(function ClockHUD({ isDark }) {
  const [time, setTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-mono flex items-center gap-2 border ${isDark ? 'bg-stone-900/90 border-white/10 text-stone-300' : 'bg-white/90 border-slate-200 text-stone-700 shadow-sm'}`}>
      <Clock size={13} className="text-brand-orange" />
      <span className="hidden sm:inline">{time.toLocaleDateString([], { month: 'short', day: 'numeric', weekday: 'short' })}</span>
      <span className="hidden sm:inline opacity-40">|</span>
      <span className="font-bold tracking-widest tabular-nums text-brand-orange">
        {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
      </span>
    </div>
  );
});

export default function Login() {
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [pin, setPin] = useState('');

  const [isSuperAdminModalOpen, setIsSuperAdminModalOpen] = useState(false);
  const [superUsername, setSuperUsername] = useState('');
  const [superPassword, setSuperPassword] = useState('');
  const [superLoading, setSuperLoading] = useState(false);

  // Server QR Code Modal State
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const login = useAuthStore((state) => state.login);
  const { theme, toggleTheme, initTheme } = useThemeStore();
  const venueName = useVenueStore((state) => state.venueName);
  const loginBackground = useVenueStore((state) => state.loginBackground);
  const navigate = useNavigate();

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  useEffect(() => {
    api.get('auth/public-users/')
      .then(res => setUsers(res.data))
      .catch(() => { });

    api.get('setup/status/')
      .then(res => {
        if (res.data?.server_url) {
          setServerUrl(res.data.server_url);
        } else if (typeof window !== 'undefined') {
          setServerUrl(window.location.origin);
        }
      })
      .catch(() => {
        if (typeof window !== 'undefined') setServerUrl(window.location.origin);
      });
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (isSuperAdminModalOpen || isQrModalOpen) return;

      if (!selectedUser) {
        if (e.key === '/') {
          e.preventDefault();
          document.getElementById('staff-search-hud')?.focus();
        }
        return;
      }

      if (e.key >= '0' && e.key <= '9') {
        handleKeyClick(e.key);
      } else if (e.key === 'Backspace') {
        handleKeyClick('backspace');
      } else if (e.key.toLowerCase() === 'c' || e.key === 'Escape') {
        if (e.key === 'Escape') {
          setSelectedUser(null);
          setPin('');
        } else {
          handleKeyClick('clear');
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedUser, isSuperAdminModalOpen, isQrModalOpen]);

  useEffect(() => {
    if (pin.length === 4 && selectedUser) {
      handlePinLogin();
    }
  }, [pin]);

  const handleKeyClick = (key) => {
    if (key === 'clear') {
      setPin('');
    } else if (key === 'backspace') {
      setPin(prev => prev.slice(0, -1));
    } else {
      setPin(prev => (prev.length < 4 ? prev + key : prev));
    }
  };

  const handlePinLogin = async () => {
    try {
      const response = await api.post('auth/pin-login/', {
        user_id: selectedUser.id,
        pin
      });
      login(response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
      toast.success(`Welcome back, ${selectedUser.username}!`);

      if (selectedUser.role === 'cashier') {
        navigate('/cashier');
      } else {
        // Landing screen is now Dining Floor & Tables
        navigate('/');
      }
    } catch (err) {
      toast.error('Invalid Security PIN');
      setPin('');
    }
  };

  const handleSuperAdminLogin = async (e) => {
    e.preventDefault();
    setSuperLoading(true);
    try {
      const res = await api.post('auth/login/', {
        username: superUsername.trim(),
        password: superPassword
      });
      login(res.data.access);
      localStorage.setItem('refresh_token', res.data.refresh);
      toast.success(`Master Session Authorized: ${superUsername}`);
      navigate('/');
    } catch (err) {
      toast.error('Invalid Super-Admin credentials');
    } finally {
      setSuperLoading(false);
    }
  };

  const handleCopyUrl = () => {
    if (!serverUrl) return;
    navigator.clipboard.writeText(serverUrl);
    setCopiedUrl(true);
    toast.success('Server URL copied to clipboard!');
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const getInitials = (name) => (name || 'U').substring(0, 2).toUpperCase();

  const roleConfigs = {
    admin: { label: 'Admin', icon: ShieldCheck, color: 'text-amber-500', border: 'border-amber-500/30', bg: 'bg-amber-500/10' },
    manager: { label: 'Manager', icon: Sparkles, color: 'text-orange-500', border: 'border-orange-500/30', bg: 'bg-orange-500/10' },
    waitstaff: { label: 'Waitstaff', icon: UtensilsCrossed, color: 'text-emerald-500', border: 'border-emerald-500/30', bg: 'bg-emerald-500/10' },
    cashier: { label: 'Cashier', icon: UserCheck, color: 'text-sky-500', border: 'border-sky-500/30', bg: 'bg-sky-500/10' }
  };

  const getRoleBadge = (role) => {
    const config = roleConfigs[role] || {
      label: role,
      icon: UserCheck,
      color: 'text-stone-400',
      border: 'border-stone-500/30',
      bg: 'bg-stone-500/10'
    };
    const Icon = config.icon;

    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase font-bold tracking-wider border ${config.bg} ${config.color} ${config.border}`}>
        <Icon size={12} />
        {config.label}
      </span>
    );
  };

  const roleCounts = useMemo(() => {
    const counts = { all: users.length };
    users.forEach(u => {
      counts[u.role] = (counts[u.role] || 0) + 1;
    });
    return counts;
  }, [users]);

  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchesSearch = u.username.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRole = selectedRole === 'all' || u.role === selectedRole;
      return matchesSearch && matchesRole;
    });
  }, [users, searchQuery, selectedRole]);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace'];

  const isDark = theme === 'dark';
  const activeBg = loginBackground || '/background.jpg';

  const qrSvg = serverUrl ? generateQrSvg(serverUrl, 200) : '';

  return (
    <div className={`relative h-[100dvh] w-screen overflow-hidden flex flex-col items-center justify-between p-3 sm:p-6 md:p-8 select-none transition-colors duration-300 ${isDark ? 'bg-[#090807] text-stone-100' : 'bg-slate-100 text-stone-800'}`}>

      <div
        className="absolute inset-0 bg-cover bg-center transition-all duration-700 pointer-events-none scale-105"
        style={{ backgroundImage: `url('${activeBg}')` }}
      />

      <div
        className={`absolute inset-0 pointer-events-none transition-colors duration-500 ${isDark
          ? 'bg-gradient-to-b from-black/85 via-black/75 to-black/90 backdrop-blur-[1px]'
          : 'bg-gradient-to-b from-slate-950/70 via-slate-900/60 to-slate-950/75 backdrop-blur-[1px]'
          }`}
      />

      <header className="relative z-20 w-full max-w-6xl flex items-center justify-between py-1.5 shrink-0 px-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-orange to-amber-700 flex items-center justify-center font-serif font-extrabold text-white text-lg shadow-md border border-brand-orange/30">
            {venueName.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="font-bold text-sm tracking-wide flex items-center gap-2 text-white">
              {venueName.toUpperCase()} <span className="text-[9px] text-brand-orange font-mono tracking-widest px-1.5 py-0.5 rounded bg-brand-orange-light border border-brand-orange/25">TERMINAL</span>
            </div>
            <div className="text-[10px] text-stone-300 tracking-wider font-mono flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> OFFLINE ACCESS ACTIVE
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Scan QR to Connect Mobile Device */}
          <button
            type="button"
            onClick={() => setIsQrModalOpen(true)}
            className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition-all flex items-center gap-1.5 border shadow-sm ${isDark
              ? 'bg-stone-900/90 border-white/10 text-stone-300 hover:text-white hover:border-brand-orange'
              : 'bg-white/90 border-slate-200 text-stone-700 hover:text-black hover:border-brand-orange'
              }`}
            title="Scan QR Code to open POS directly on mobile phone"
          >
            <Smartphone size={14} className="text-brand-orange" />
            <span className="hidden sm:inline">Connect Phone</span>
            <QrCode size={14} className="opacity-80" />
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            className={`p-2 rounded-xl transition-all border ${isDark ? 'bg-stone-900/90 border-white/10 text-amber-300 hover:bg-stone-800' : 'bg-white/90 border-slate-200 text-stone-700 hover:bg-white shadow-sm'}`}
            title="Toggle Light / Dark Mode"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <ClockHUD isDark={isDark} />
        </div>
      </header>

      <main className="relative z-20 my-auto w-full max-w-5xl flex flex-col items-center justify-center py-2 sm:py-4">

        {!selectedUser ? (
          <div className={`w-full rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 md:p-10 scale-in-vault flex flex-col border ${isDark ? 'glass-vault border-white/10 shadow-[0_30px_100px_rgba(0,0,0,0.9)]' : 'bg-white/95 border-slate-200/90 shadow-[0_25px_80px_rgba(0,0,0,0.45)] backdrop-blur-xl'}`}>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-wide">
                  Staff Sign In
                </h1>
                <p className="text-xs text-text-muted font-mono mt-0.5">SELECT PROFILE TO LOG IN</p>
              </div>

              <div className="relative w-full md:w-72">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
                <input
                  id="staff-search-hud"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find staff (or press '/')..."
                  className={`w-full rounded-xl pl-9 pr-9 py-2.5 text-xs sm:text-sm outline-none border transition-all ${isDark ? 'bg-stone-900/80 border-white/10 text-stone-200 focus:border-brand-orange' : 'bg-slate-50 border-slate-200 text-stone-800 focus:border-brand-orange'}`}
                />
                <span className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-text-muted font-mono px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/5 border border-current">
                  /
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-4 shrink-0 hide-scrollbar border-b border-border-light">
              {[
                { id: 'all', label: 'All Personnel', icon: Layers },
                { id: 'waitstaff', label: 'Waitstaff', icon: UtensilsCrossed },
                { id: 'cashier', label: 'Cashier', icon: UserCheck },
                { id: 'manager', label: 'Manager', icon: Sparkles },
                { id: 'admin', label: 'Admin', icon: ShieldCheck }
              ].map(tab => {
                const count = roleCounts[tab.id] || 0;
                const isActive = selectedRole === tab.id;
                const TabIcon = tab.icon;

                return (
                  <button
                    key={tab.id}
                    onClick={() => setSelectedRole(tab.id)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all duration-200 active:scale-95 border ${isActive
                      ? 'bg-brand-orange text-white border-brand-orange shadow-md shadow-brand-orange/20'
                      : isDark
                        ? 'bg-white/[0.03] text-stone-400 border-white/5 hover:bg-white/[0.08]'
                        : 'bg-slate-100 text-stone-600 border-slate-200 hover:bg-slate-200'
                      }`}
                  >
                    <TabIcon size={13} />
                    <span>{tab.label}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${isActive ? 'bg-black/20 text-white' : 'bg-black/5 dark:bg-white/10 text-text-muted'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 max-h-[48dvh] sm:max-h-[52dvh] overflow-y-auto pr-1">
              {filteredUsers.map(u => (
                <button
                  key={u.id}
                  onClick={() => {
                    setSelectedUser(u);
                    setPin('');
                  }}
                  className={`p-4 sm:p-5 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer select-none relative overflow-hidden border transition-all duration-200 active:scale-95 ${isDark
                    ? 'vault-card hover:border-brand-orange/60'
                    : 'bg-slate-50/90 border-slate-200/90 hover:bg-orange-50/60 hover:border-brand-orange/60 shadow-sm'
                    }`}
                >
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
                  </div>

                  <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-base sm:text-lg font-mono font-bold mb-3 shadow-md transition-all ${isDark
                    ? 'bg-gradient-to-b from-stone-800 to-stone-950 border border-white/10 text-amber-200'
                    : 'bg-gradient-to-b from-white to-slate-100 border border-slate-200 text-brand-orange'
                    }`}>
                    {getInitials(u.username)}
                  </div>

                  <div className="font-bold text-sm tracking-wide truncate w-full mb-1.5">
                    {u.username}
                  </div>

                  <div>
                    {getRoleBadge(u.role)}
                  </div>
                </button>
              ))}

              {filteredUsers.length === 0 && (
                <div className="col-span-full py-16 text-center text-text-muted font-mono text-xs sm:text-sm">
                  {users.length === 0 ? 'NO STAFF ONBOARDED YET.' : 'NO STAFF PROFILE MATCHES CRITERIA.'}
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-white/10 flex justify-center">
              <button
                type="button"
                onClick={() => setIsSuperAdminModalOpen(true)}
                className="text-xs text-text-muted hover:text-brand-orange flex items-center gap-1.5 font-mono py-1 px-3 rounded-lg hover:bg-white/5 transition-colors"
              >
                <KeyRound size={13} /> Master Super-Admin Console
              </button>
            </div>

          </div>
        ) : (
          <div className={`w-full max-w-sm rounded-[2.5rem] p-6 sm:p-8 shadow-2xl scale-in-vault relative flex flex-col border ${isDark ? 'glass-vault border-brand-orange/30' : 'bg-white border-slate-200'}`}>

            <button
              onClick={() => {
                setSelectedUser(null);
                setPin('');
              }}
              className={`absolute top-6 left-6 p-2 rounded-xl transition-colors border ${isDark ? 'text-stone-400 hover:text-stone-100 hover:bg-white/10 border-transparent' : 'text-stone-500 hover:text-stone-900 hover:bg-slate-100 border-slate-200'}`}
              title="Change Account"
            >
              <ArrowLeft size={18} />
            </button>

            <div className="flex flex-col items-center text-center mb-5 mt-1">
              <div className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center text-xl sm:text-2xl font-mono font-bold mb-2.5 shadow-md border ${isDark
                ? 'bg-gradient-to-b from-amber-600/30 to-stone-950 border-amber-500/50 text-amber-200'
                : 'bg-gradient-to-b from-brand-orange-light to-white border-brand-orange/40 text-brand-orange'
                }`}>
                {getInitials(selectedUser.username)}
              </div>
              <h2 className="text-xl font-bold tracking-wide mb-1">
                {selectedUser.username}
              </h2>
              {getRoleBadge(selectedUser.role)}
            </div>

            <div className="flex justify-center items-center gap-3.5 mb-6 h-8">
              {[...Array(4)].map((_, i) => {
                const filled = i < pin.length;
                return (
                  <div
                    key={i}
                    className={`rounded-full transition-all duration-200 ${filled
                      ? 'w-4 h-4 bg-brand-orange border-2 border-amber-300 shadow-[0_0_15px_#f97316] scale-110'
                      : isDark
                        ? 'w-3 h-3 bg-stone-900 border border-white/15'
                        : 'w-3 h-3 bg-slate-200 border border-slate-300'
                      }`}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {keys.map((key) => {
                const isClear = key === 'clear';
                const isBack = key === 'backspace';

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeyClick(key)}
                    className={`h-14 sm:h-16 rounded-2xl font-mono font-bold text-xl sm:text-2xl transition-all duration-100 active:scale-90 flex items-center justify-center select-none shadow-sm border ${isClear
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-500 hover:bg-rose-500/20'
                      : isBack
                        ? isDark ? 'bg-stone-900/60 border-white/10 text-stone-400 hover:bg-stone-800' : 'bg-slate-100 border-slate-200 text-stone-500 hover:bg-slate-200'
                        : isDark
                          ? 'bg-white/[0.04] border-white/10 text-stone-100 hover:border-brand-orange/50 hover:bg-brand-orange/10'
                          : 'bg-slate-50 border-slate-200 text-stone-800 hover:border-brand-orange hover:bg-amber-50'
                      }`}
                  >
                    {isClear ? <span className="text-xs sm:text-sm font-sans font-bold">CLR</span> : isBack ? <Delete size={20} /> : key}
                  </button>
                );
              })}
            </div>

            <div className="text-center text-[10px] text-text-muted font-mono mt-5 tracking-wider">
              KEYPAD OR PHYSICAL NUMPAD ENGAGED
            </div>

          </div>
        )}

      </main>

      {/* 1. Master Super-Admin Credentials Modal */}
      {isSuperAdminModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2rem] w-full max-w-sm shadow-2xl border border-border-light scale-in-vault relative">
            <button
              onClick={() => setIsSuperAdminModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-6">
              <div className="w-14 h-14 bg-purple-500/10 text-purple-400 rounded-2xl flex items-center justify-center mx-auto mb-3 border border-purple-500/20">
                <ShieldCheck size={28} />
              </div>
              <h2 className="text-xl font-bold text-text-main">Master Console</h2>
              <p className="text-xs text-text-muted mt-1">Super-admin credentials with alphanumeric password.</p>
            </div>

            <form onSubmit={handleSuperAdminLogin} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Username</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={superUsername}
                  onChange={(e) => setSuperUsername(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-text-main"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={superPassword}
                  onChange={(e) => setSuperPassword(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm text-text-main"
                />
              </div>

              <button
                type="submit"
                disabled={superLoading}
                className="w-full py-3.5 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 transition-all active:scale-95 disabled:opacity-50 mt-2"
              >
                <LogIn size={16} /> {superLoading ? 'Verifying...' : 'Authenticate'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 2. Server Connect Mobile QR Code Modal */}
      {isQrModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-sm shadow-2xl border border-brand-orange/30 scale-in-vault relative text-center">
            <button
              onClick={() => setIsQrModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-bg-main rounded-full"
            >
              <X size={18} />
            </button>

            <div className="w-14 h-14 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-3 border border-brand-orange/30">
              <Smartphone size={28} />
            </div>

            <h2 className="text-xl font-bold text-text-main mb-1">Connect Mobile Terminal</h2>
            <p className="text-xs text-text-muted mb-4">
              Scan this QR code with any phone or tablet connected to the venue Wi-Fi to open the POS directly.
            </p>

            <div className="bg-white p-4 rounded-2xl shadow-inner border border-stone-300 w-max mx-auto mb-4 flex flex-col items-center">
              <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <div className="text-[10px] text-stone-500 font-mono mt-1 font-bold">
                SCAN WITH PHONE CAMERA
              </div>
            </div>

            <div className="bg-bg-main p-3 rounded-2xl border border-border-light font-mono text-xs text-brand-orange font-bold truncate mb-4 flex items-center justify-between">
              <span className="truncate">{serverUrl}</span>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="p-1.5 text-text-muted hover:text-text-main rounded-lg ml-2 shrink-0"
                title="Copy Server Link"
              >
                {copiedUrl ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsQrModalOpen(false)}
              className="w-full py-3 bg-bg-main border border-border-light rounded-xl font-bold text-xs text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <footer className="relative z-20 w-full max-w-5xl flex items-center justify-between text-[10px] text-stone-400 font-mono tracking-widest py-1 px-2 border-t border-white/10">
        <div>{venueName.toUpperCase()} ARCHITECTURE</div>
        <div className="hidden sm:inline">HOSPITALITY MANAGEMENT SYSTEM</div>
        <div>UNIVERSAL TERMINAL</div>
      </footer>

    </div>
  );
}