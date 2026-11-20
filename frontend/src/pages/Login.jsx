import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Delete, ArrowLeft, Search, Clock, Shield, Sparkles, Wine, Coffee, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';

export default function Login() {
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState(null);
  const [pin, setPin] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();

  // Real-time atmospheric bar clock
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch staff
  useEffect(() => {
    api.get('auth/public-users/')
      .then(res => setUsers(res.data))
      .catch(() => { });
  }, []);

  // Physical Keyboard listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!selectedUser) return;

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

  // Auto-submit when exactly 4 digits are entered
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

  const getRoleBadge = (role) => {
    const badges = {
      admin: {
        label: 'Admin',
        icon: Shield,
        className: 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      },
      manager: {
        label: 'Manager',
        icon: Sparkles,
        className: 'bg-orange-500/15 text-orange-300 border-orange-500/30'
      },
      bartender: {
        label: 'Bartender',
        icon: Wine,
        className: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      },
      server: {
        label: 'Server',
        icon: Coffee,
        className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      },
      cashier: {
        label: 'Cashier',
        icon: UserCheck,
        className: 'bg-sky-500/15 text-sky-300 border-sky-500/30'
      }
    };

    const config = badges[role] || {
      label: role,
      icon: UserCheck,
      className: 'bg-stone-500/15 text-stone-300 border-stone-500/30'
    };

    const Icon = config.icon;

    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${config.className}`}>
        <Icon size={12} />
        {config.label}
      </span>
    );
  };

  const filteredUsers = users.filter(u =>
    u.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace'];

  return (
    <div className="relative min-h-[100dvh] w-screen overflow-hidden flex flex-col items-center justify-between p-4 sm:p-8 bg-[#090807] text-stone-100 selection:bg-amber-500/30">

      {/* --- BACKGROUND IMAGE LAYER WITH ATMOSPHERIC DIMMING --- */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-25 mix-blend-luminosity scale-105 pointer-events-none"
        style={{ backgroundImage: `url('./background.jpg'), radial-gradient(circle at center, #291a10 50%, #090807 100%)` }}
      />

      {/* Radial Warm Ambient Glows (Simulates low amber bar lighting) */}
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-amber-600/20 rounded-full blur-[120px] pointer-events-none animate-ambient" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-orange-700/15 rounded-full blur-[140px] pointer-events-none animate-ambient" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/60 to-black/90 pointer-events-none" />

      {/* --- TOP STATUS BAR --- */}
      <header className="relative z-10 w-full max-w-5xl flex items-center justify-between py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-600/80 to-amber-900/90 flex items-center justify-center font-serif font-extrabold text-amber-200 text-lg shadow-[0_0_20px_rgba(245,158,11,0.25)] border border-amber-400/20">
            BL
          </div>
          <div>
            <div className="font-serif font-bold text-stone-200 text-sm tracking-wide flex items-center gap-2">
              BAR LODI <span className="text-[10px] text-amber-400/80 uppercase font-sans font-semibold tracking-widest px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">Est. 1938</span>
            </div>
            <div className="text-[11px] text-stone-400 tracking-wider font-mono">ASMARA • OFFLINE TERMINAL</div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="glass-panel px-3.5 py-1.5 rounded-full text-xs font-mono text-stone-300 flex items-center gap-2 shadow-inner border border-white/5">
            <Clock size={14} className="text-amber-400" />
            <span>{currentTime.toLocaleDateString([], { month: 'short', day: 'numeric' })}</span>
            <span className="text-stone-500">|</span>
            <span className="text-amber-300 font-bold tracking-widest">{currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
          </div>
        </div>
      </header>

      {/* --- MAIN HERO CARD --- */}
      <main className="relative z-10 my-auto w-full max-w-4xl flex flex-col items-center justify-center py-6">

        {!selectedUser ? (
          /* ================= SCREEN A: USER SELECTION ================= */
          <div className="glass-panel w-full rounded-[2.5rem] p-6 sm:p-10 shadow-[0_25px_80px_rgba(0,0,0,0.85)] border border-white/10 scale-in-center">

            {/* Header with Search */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
              <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-100 flex items-center gap-2">
                  Staff Sign In
                </h1>
                <p className="text-xs sm:text-sm text-stone-400 mt-1">Select your account profile to access register</p>
              </div>

              {users.length > 4 && (
                <div className="relative w-full sm:w-64">
                  <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Find staff..."
                    className="w-full bg-stone-900/60 border border-white/10 rounded-xl pl-9 pr-3.5 py-2 text-xs sm:text-sm text-stone-200 outline-none focus:border-amber-500/60 placeholder:text-stone-500 transition-colors"
                  />
                </div>
              )}
            </div>

            {/* Staff Card Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 max-h-[55dvh] overflow-y-auto pr-1">
              {filteredUsers.map(u => (
                <button
                  key={u.id}
                  onClick={() => {
                    setSelectedUser(u);
                    setPin('');
                  }}
                  className="glass-card group p-5 rounded-2xl flex flex-col items-center justify-center text-center transition-all duration-200 active:scale-95 shadow-sm relative overflow-hidden"
                >
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-b from-stone-800 to-stone-900/90 border border-white/10 flex items-center justify-center text-lg font-bold text-amber-200 mb-3.5 shadow-md group-hover:scale-105 group-hover:border-amber-500/50 group-hover:shadow-[0_0_20px_rgba(245,158,11,0.25)] transition-all">
                    {getInitials(u.username)}
                  </div>
                  <div className="font-bold text-stone-200 text-sm tracking-wide truncate w-full mb-1 group-hover:text-amber-300 transition-colors">
                    {u.username}
                  </div>
                  <div>
                    {getRoleBadge(u.role)}
                  </div>
                </button>
              ))}

              {filteredUsers.length === 0 && (
                <div className="col-span-full py-16 text-center text-stone-400 text-sm">
                  {users.length === 0 ? 'Loading staff profiles...' : 'No staff profile matches your search.'}
                </div>
              )}
            </div>

          </div>
        ) : (
          /* ================= SCREEN B: PIN PAD ================= */
          <div className="glass-panel w-full max-w-sm rounded-[2.5rem] p-8 sm:p-10 shadow-[0_30px_90px_rgba(0,0,0,0.9)] border border-amber-500/20 scale-in-center relative">

            {/* Back button */}
            <button
              onClick={() => {
                setSelectedUser(null);
                setPin('');
              }}
              className="absolute top-6 left-6 p-2 rounded-xl text-stone-400 hover:text-stone-100 hover:bg-white/5 transition-colors"
              title="Change Account"
            >
              <ArrowLeft size={20} />
            </button>

            {/* Selected Profile Header */}
            <div className="flex flex-col items-center text-center mb-6 mt-2">
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-b from-amber-600/30 to-amber-950/60 border border-amber-500/40 flex items-center justify-center text-2xl font-bold text-amber-200 mb-3 shadow-[0_0_25px_rgba(245,158,11,0.3)]">
                {getInitials(selectedUser.username)}
              </div>
              <h2 className="text-xl font-bold text-stone-100 tracking-wide mb-1">
                {selectedUser.username}
              </h2>
              {getRoleBadge(selectedUser.role)}
            </div>

            {/* Glowing PIN Dots */}
            <div className="flex justify-center items-center gap-3.5 mb-8 h-8">
              {[...Array(4)].map((_, i) => {
                const filled = i < pin.length;
                return (
                  <div
                    key={i}
                    className={`rounded-full transition-all duration-200 ${filled
                        ? 'w-4 h-4 bg-amber-400 border-2 border-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.9)] scale-110'
                        : 'w-3.5 h-3.5 bg-stone-800 border border-white/10'
                      }`}
                  />
                );
              })}
            </div>

            {/* Tactile Keypad */}
            <div className="grid grid-cols-3 gap-3">
              {keys.map((key) => {
                const isClear = key === 'clear';
                const isBack = key === 'backspace';

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeyClick(key)}
                    className={`h-16 rounded-2xl font-bold text-2xl transition-all duration-150 active:scale-95 flex items-center justify-center shadow-md select-none border ${isClear
                        ? 'bg-rose-950/40 border-rose-800/40 text-rose-300 hover:bg-rose-900/50'
                        : isBack
                          ? 'bg-stone-800/50 border-white/5 text-stone-400 hover:bg-stone-800 hover:text-stone-200'
                          : 'bg-white/[0.04] border-white/10 text-stone-200 hover:border-amber-500/50 hover:bg-amber-500/10 hover:text-amber-300 shadow-inner'
                      }`}
                  >
                    {isClear ? <span className="text-base font-sans font-bold">CLR</span> : isBack ? <Delete size={22} /> : key}
                  </button>
                );
              })}
            </div>

            <div className="text-center text-[11px] text-stone-500 mt-6 tracking-wide">
              Tap screen or type digits on physical keyboard
            </div>

          </div>
        )}

      </main>

      {/* --- FOOTER --- */}
      <footer className="relative z-10 w-full text-center text-xs text-stone-500 font-mono tracking-wider py-2">
        BAR LODI POS • CLASSIC • COZY • TIMELESS
      </footer>

    </div>
  );
}