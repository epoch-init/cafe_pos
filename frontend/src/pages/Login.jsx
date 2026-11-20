import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Delete,
  ArrowLeft,
  Search,
  Clock,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Coffee,
  UserCheck,
  Layers,
  Sun,
  Moon,
  ChefHat
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import useThemeStore from '../store/themeStore';

export default function Login() {
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [pin, setPin] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const login = useAuthStore((state) => state.login);
  const { theme, toggleTheme, initTheme } = useThemeStore();
  const navigate = useNavigate();

  useEffect(() => {
    initTheme();
  }, [initTheme]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    api.get('auth/public-users/')
      .then(res => setUsers(res.data))
      .catch(() => { });
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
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
  }, [selectedUser]);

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
      navigate('/');
    } catch (err) {
      toast.error('Invalid Security PIN');
      setPin('');
    }
  };

  const getInitials = (name) => (name || 'U').substring(0, 2).toUpperCase();

  const roleConfigs = {
    admin: { label: 'Admin', icon: ShieldCheck, color: 'text-amber-500', border: 'border-amber-500/30', bg: 'bg-amber-500/10' },
    manager: { label: 'Manager', icon: Sparkles, color: 'text-orange-500', border: 'border-orange-500/30', bg: 'bg-orange-500/10' },
    waitstaff: { label: 'Waitstaff', icon: UtensilsCrossed, color: 'text-emerald-500', border: 'border-emerald-500/30', bg: 'bg-emerald-500/10' },
    server: { label: 'Server', icon: Coffee, color: 'text-teal-500', border: 'border-teal-500/30', bg: 'bg-teal-500/10' },
    kitchen: { label: 'Kitchen', icon: ChefHat, color: 'text-rose-500', border: 'border-rose-500/30', bg: 'bg-rose-500/10' },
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

  return (
    <div className={`relative h-[100dvh] w-screen overflow-hidden flex flex-col items-center justify-between p-3 sm:p-6 md:p-8 select-none transition-colors duration-300 ${isDark ? 'bg-[#090807] text-stone-100' : 'bg-slate-100 text-stone-800'}`}>

      {/* Background Decor Layer */}
      {isDark ? (
        <>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden opacity-10">
            <div className="w-[750px] h-[750px] rounded-full border border-dashed border-amber-500/40 animate-dial-slow" />
            <div className="absolute w-[540px] h-[540px] rounded-full border border-dotted border-stone-400/30 animate-dial-reverse" />
          </div>
          <div className="absolute top-1/4 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-500/30 to-transparent pointer-events-none animate-anamorphic" />
          <div className="absolute -top-32 -left-32 w-80 sm:w-[480px] h-80 sm:h-[480px] bg-amber-600/10 rounded-full blur-[140px] pointer-events-none animate-ambient" />
        </>
      ) : (
        <>
          <div className="absolute -top-32 -left-32 w-80 sm:w-[480px] h-80 sm:h-[480px] bg-orange-200/40 rounded-full blur-[140px] pointer-events-none" />
          <div className="absolute -bottom-32 -right-32 w-80 sm:w-[480px] h-80 sm:h-[480px] bg-amber-100/60 rounded-full blur-[140px] pointer-events-none" />
        </>
      )}

      {/* Top Status & Controls Header */}
      <header className="relative z-20 w-full max-w-6xl flex items-center justify-between py-1.5 shrink-0 px-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-orange to-amber-700 flex items-center justify-center font-serif font-extrabold text-white text-lg shadow-md border border-brand-orange/30">
            LP
          </div>
          <div>
            <div className="font-bold text-sm tracking-wide flex items-center gap-2">
              LODI POS <span className="text-[9px] text-brand-orange font-mono tracking-widest px-1.5 py-0.5 rounded bg-brand-orange-light border border-brand-orange/25">SYSTEM</span>
            </div>
            <div className="text-[10px] text-text-muted tracking-wider font-mono flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> RESTAURANT & CAFE TERMINAL
            </div>
          </div>
        </div>

        {/* Right Status + Light/Dark Switcher */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            className={`p-2 rounded-xl transition-all border ${isDark ? 'bg-stone-900 border-white/10 text-amber-300 hover:bg-stone-800' : 'bg-white border-slate-200 text-stone-700 hover:bg-slate-50 shadow-sm'}`}
            title="Toggle Light / Dark Mode"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>

          <div className={`px-3 sm:px-4 py-1.5 rounded-full text-xs font-mono flex items-center gap-2 border ${isDark ? 'bg-stone-900/90 border-white/10 text-stone-300' : 'bg-white border-slate-200 text-stone-600 shadow-sm'}`}>
            <Clock size={13} className="text-brand-orange" />
            <span className="hidden sm:inline">{currentTime.toLocaleDateString([], { month: 'short', day: 'numeric', weekday: 'short' })}</span>
            <span className="hidden sm:inline opacity-40">|</span>
            <span className="font-bold tracking-widest tabular-nums text-brand-orange">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </div>
        </div>
      </header>

      {/* Main Roster Deck / PIN Safe */}
      <main className="relative z-20 my-auto w-full max-w-5xl flex flex-col items-center justify-center py-2 sm:py-4">

        {!selectedUser ? (
          /* SCREEN A: STAFF ROSTER DECK */
          <div className={`w-full rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 md:p-10 scale-in-vault flex flex-col border ${isDark ? 'glass-vault border-white/10' : 'bg-white/95 border-slate-200/90 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.06)] backdrop-blur-xl'}`}>

            {/* Header & Search HUD */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-wide">
                  Staff Deployment Deck
                </h1>
                <p className="text-xs text-text-muted font-mono mt-0.5">SELECT PROFILE FOR SYSTEM CLEARANCE</p>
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

            {/* Role Filter Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-4 shrink-0 hide-scrollbar border-b border-border-light">
              {[
                { id: 'all', label: 'All Personnel', icon: Layers },
                { id: 'waitstaff', label: 'Waitstaff', icon: UtensilsCrossed },
                { id: 'server', label: 'Server', icon: Coffee },
                { id: 'kitchen', label: 'Kitchen', icon: ChefHat },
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

            {/* Dynamic Staff Grid */}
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
                  {users.length === 0 ? 'SYNCHRONIZING PERSONNEL ROSTER...' : 'NO STAFF PROFILE MATCHES CRITERIA.'}
                </div>
              )}
            </div>

          </div>
        ) : (
          /* SCREEN B: PIN PAD */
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

            {/* Glowing PIN Dots */}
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

            {/* Keypad */}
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

      {/* Footer */}
      <footer className="relative z-20 w-full max-w-5xl flex items-center justify-between text-[10px] text-text-muted font-mono tracking-widest py-1 px-2 border-t border-border-light">
        <div>LODI POS ARCHITECTURE</div>
        <div className="hidden sm:inline">HOSPITALITY MANAGEMENT SYSTEM</div>
        <div>UNIVERSAL TERMINAL</div>
      </footer>

    </div>
  );
}