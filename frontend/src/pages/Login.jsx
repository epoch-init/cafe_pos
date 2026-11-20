import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Delete,
  ArrowLeft,
  Search,
  Clock,
  ShieldCheck,
  Sparkles,
  Wine,
  Coffee,
  UserCheck,
  Flame,
  Layers,
  Fingerprint,
  Activity,
  LockKeyhole
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';

export default function Login() {
  const [users, setUsers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [pin, setPin] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();

  // High-precision clockwork chronograph timer
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Fetch verified active staff
  useEffect(() => {
    api.get('auth/public-users/')
      .then(res => setUsers(res.data))
      .catch(() => { });
  }, []);

  // Global mechanical keyboard handler (0-9, Backspace, Escape, Clear)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!selectedUser) {
        // Quick hotkey: '/' focuses search input when in roster view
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

  // Auto-submit when tumbler is fully engaged (4 digits)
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
      toast.success(`Access Granted: ${selectedUser.username}`);
      navigate('/');
    } catch (err) {
      toast.error('Security Clearance Denied');
      setPin('');
    }
  };

  const getInitials = (name) => (name || 'U').substring(0, 2).toUpperCase();

  // Role architecture with custom badge colors and icons
  const roleConfigs = {
    admin: { label: 'Admin', icon: ShieldCheck, color: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/10' },
    manager: { label: 'Manager', icon: Sparkles, color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/10' },
    bartender: { label: 'Bartender', icon: Wine, color: 'text-rose-400', border: 'border-rose-500/30', bg: 'bg-rose-500/10' },
    server: { label: 'Server', icon: Coffee, color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/10' },
    cashier: { label: 'Cashier', icon: UserCheck, color: 'text-sky-400', border: 'border-sky-500/30', bg: 'bg-sky-500/10' }
  };

  const getRoleBadge = (role) => {
    const config = roleConfigs[role] || {
      label: role,
      icon: UserCheck,
      color: 'text-stone-300',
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

  // Telemetry: Calculate exact staffing by role sector
  const roleCounts = useMemo(() => {
    const counts = { all: users.length };
    users.forEach(u => {
      counts[u.role] = (counts[u.role] || 0) + 1;
    });
    return counts;
  }, [users]);

  // Scalable user filtration: Role sector + Search HUD
  const filteredUsers = useMemo(() => {
    return users.filter(u => {
      const matchesSearch = u.username.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRole = selectedRole === 'all' || u.role === selectedRole;
      return matchesSearch && matchesRole;
    });
  }, [users, searchQuery, selectedRole]);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace'];

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden flex flex-col items-center justify-between p-3 sm:p-6 md:p-8 bg-[#090807] text-stone-100 select-none">

      {/* ====================================================================
          LAYER 1: CINEMATIC CHRONOGRAPH BACKGROUND (Astrolabe & Dials)
          ==================================================================== */}
      {/* Primary Local Vignette Backdrop */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-30 mix-blend-luminosity scale-105 pointer-events-none"
        style={{ backgroundImage: `url('background.jpg'), radial-gradient(circle at center, #24160d 0%, #090807 50%)` }}
      />

      {/* Rotating Clockwork Chronograph Rings */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden opacity-15">
        <div className="w-[750px] h-[750px] rounded-full border border-dashed border-amber-500/40 animate-dial-slow" />
        <div className="absolute w-[540px] h-[540px] rounded-full border border-dotted border-stone-400/30 animate-dial-reverse" />
        <div className="absolute w-[320px] h-[320px] rounded-full border border-white/10" />
      </div>

      {/* Anamorphic Panavision Lens Flare (Horizontal Amber Filament Streak) */}
      <div className="absolute top-1/4 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-500/40 to-transparent pointer-events-none animate-anamorphic" />

      {/* Low-Frequency Radial Bar Light Embers */}
      <div className="absolute -top-32 -left-32 w-80 sm:w-[480px] h-80 sm:h-[480px] bg-amber-600/15 rounded-full blur-[140px] pointer-events-none animate-ambient" />
      <div className="absolute -bottom-32 -right-32 w-80 sm:w-[520px] h-80 sm:h-[520px] bg-orange-700/10 rounded-full blur-[160px] pointer-events-none animate-ambient" />
      <div className="absolute inset-0 bg-gradient-to-b from-black/85 via-black/60 to-black/95 pointer-events-none" />

      {/* ====================================================================
          LAYER 2: TOP TELEMETRY BAR
          ==================================================================== */}
      <header className="relative z-20 w-full max-w-6xl flex items-center justify-between py-1.5 shrink-0 px-2">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-900 flex items-center justify-center font-serif font-extrabold text-amber-100 text-lg shadow-[0_0_25px_rgba(245,158,11,0.35)] border border-amber-400/40">
            BL
          </div>
          <div>
            <div className="font-serif font-bold text-stone-100 text-sm tracking-widest flex items-center gap-2">
              BAR LODI <span className="text-[9px] text-amber-400/90 font-mono tracking-widest px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25">1938</span>
            </div>
            <div className="text-[10px] text-stone-400 tracking-wider font-mono flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> TERMINAL 01 • OFFLINE ACTIVE
            </div>
          </div>
        </div>

        {/* Real-time Chronometer Badge */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="glass-vault px-3 sm:px-4 py-1.5 rounded-full text-xs font-mono text-stone-300 flex items-center gap-2 shadow-inner border border-white/10">
            <Clock size={13} className="text-amber-400" />
            <span className="hidden sm:inline">{currentTime.toLocaleDateString([], { month: 'short', day: 'numeric', weekday: 'short' })}</span>
            <span className="hidden sm:inline text-stone-600">|</span>
            <span className="text-amber-300 font-bold tracking-widest tabular-nums">
              {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </div>
        </div>
      </header>

      {/* ====================================================================
          LAYER 3: THE MAIN HERO CARD (ROSTER OR SAFE TUMBLER)
          ==================================================================== */}
      <main className="relative z-20 my-auto w-full max-w-5xl flex flex-col items-center justify-center py-2 sm:py-4">

        {!selectedUser ? (
          /* ================= SCREEN A: SCALABLE STAFF ROSTER VAULT ================= */
          <div className="glass-vault w-full rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 md:p-10 shadow-[0_30px_100px_rgba(0,0,0,0.9)] border border-white/10 scale-in-vault flex flex-col">

            {/* Roster Header & HUD Search */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
              <div>
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-100 flex items-center gap-2 tracking-wide">
                  Staff Deployment Deck
                </h1>
                <p className="text-xs text-stone-400 font-mono mt-0.5">SELECT PROFILE FOR SYSTEM CLEARANCE</p>
              </div>

              {/* HUD Search with Hotkey Display */}
              <div className="relative w-full md:w-72">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                <input
                  id="staff-search-hud"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Find staff (or press '/')..."
                  className="w-full bg-stone-900/80 border border-white/10 rounded-xl pl-9 pr-9 py-2.5 text-xs sm:text-sm text-stone-200 outline-none focus:border-amber-500/70 focus:ring-1 focus:ring-amber-500/50 placeholder:text-stone-500 font-sans transition-all shadow-inner"
                />
                <span className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-stone-500 font-mono px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                  /
                </span>
              </div>
            </div>

            {/* Role Sector Deck: Tidy, categorized filters for high-capacity bars */}
            <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-4 shrink-0 hide-scrollbar border-b border-white/5">
              {[
                { id: 'all', label: 'All Personnel', icon: Layers },
                { id: 'bartender', label: 'Bar', icon: Wine },
                { id: 'server', label: 'Floor', icon: Coffee },
                { id: 'cashier', label: 'Cashiers', icon: UserCheck },
                { id: 'manager', label: 'Managers', icon: Sparkles },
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
                        ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.35)]'
                        : 'bg-white/[0.03] text-stone-400 border-white/5 hover:bg-white/[0.08] hover:text-stone-200'
                      }`}
                  >
                    <TabIcon size={13} />
                    <span>{tab.label}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${isActive ? 'bg-stone-950/20 text-stone-950' : 'bg-white/10 text-stone-400'}`}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic Responsive Staff Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 max-h-[48dvh] sm:max-h-[52dvh] overflow-y-auto pr-1">
              {filteredUsers.map(u => (
                <button
                  key={u.id}
                  onClick={() => {
                    setSelectedUser(u);
                    setPin('');
                  }}
                  className="vault-card group p-4 sm:p-5 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer select-none relative overflow-hidden"
                >
                  {/* Subtle active telemetry pulse indicator */}
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
                  </div>

                  {/* Tactile Holographic Avatar */}
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-b from-stone-800 to-stone-950 border border-white/10 flex items-center justify-center text-base sm:text-lg font-mono font-bold text-amber-200 mb-3 shadow-lg group-hover:border-amber-400/60 group-hover:shadow-[0_0_25px_rgba(245,158,11,0.3)] transition-all">
                    {getInitials(u.username)}
                  </div>

                  {/* Staff Identifier */}
                  <div className="font-bold text-stone-100 text-sm tracking-wide truncate w-full mb-1.5 group-hover:text-amber-300 transition-colors">
                    {u.username}
                  </div>

                  {/* Role Crest */}
                  <div>
                    {getRoleBadge(u.role)}
                  </div>
                </button>
              ))}

              {filteredUsers.length === 0 && (
                <div className="col-span-full py-16 text-center text-stone-500 font-mono text-xs sm:text-sm">
                  {users.length === 0 ? 'SYNCHRONIZING PERSONNEL ROSTER...' : 'NO STAFF PROFILE MATCHES CRITERIA.'}
                </div>
              )}
            </div>

          </div>
        ) : (
          /* ================= SCREEN B: KINETIC TUMBLER SAFE (PIN PAD) ================= */
          <div className="glass-vault w-full max-w-sm rounded-[2.5rem] p-6 sm:p-8 shadow-[0_35px_120px_rgba(0,0,0,0.95)] border border-amber-500/30 scale-in-vault relative flex flex-col">

            {/* Account Switcher Back Button */}
            <button
              onClick={() => {
                setSelectedUser(null);
                setPin('');
              }}
              className="absolute top-6 left-6 p-2 rounded-xl text-stone-400 hover:text-stone-100 hover:bg-white/10 transition-colors border border-transparent hover:border-white/10"
              title="Change Account"
            >
              <ArrowLeft size={18} />
            </button>

            {/* Selected Profile Telemetry */}
            <div className="flex flex-col items-center text-center mb-5 mt-1">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-b from-amber-600/30 to-stone-950 border border-amber-500/50 flex items-center justify-center text-xl sm:text-2xl font-mono font-bold text-amber-200 mb-2.5 shadow-[0_0_30px_rgba(245,158,11,0.35)]">
                {getInitials(selectedUser.username)}
              </div>
              <h2 className="text-xl font-bold text-stone-100 tracking-wide mb-1">
                {selectedUser.username}
              </h2>
              {getRoleBadge(selectedUser.role)}
            </div>

            {/* Nixie-Lens PIN Status Bulbs */}
            <div className="flex justify-center items-center gap-3.5 mb-6 h-8">
              {[...Array(4)].map((_, i) => {
                const filled = i < pin.length;
                return (
                  <div
                    key={i}
                    className={`rounded-full transition-all duration-200 ${filled
                        ? 'w-4 h-4 bg-amber-400 border-2 border-amber-200 shadow-[0_0_18px_#f59e0b] scale-110'
                        : 'w-3 h-3 bg-stone-900 border border-white/15'
                      }`}
                  />
                );
              })}
            </div>

            {/* Mechanical Tactile Keypad */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {keys.map((key) => {
                const isClear = key === 'clear';
                const isBack = key === 'backspace';

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleKeyClick(key)}
                    className={`h-14 sm:h-16 rounded-2xl font-mono font-bold text-xl sm:text-2xl transition-all duration-100 active:scale-90 flex items-center justify-center select-none shadow-md border ${isClear
                        ? 'bg-rose-950/40 border-rose-800/40 text-rose-300 hover:bg-rose-900/60 active:bg-rose-800'
                        : isBack
                          ? 'bg-stone-900/60 border-white/10 text-stone-400 hover:bg-stone-800 active:bg-stone-700'
                          : 'bg-white/[0.04] border-white/10 text-stone-100 hover:border-amber-400/50 hover:bg-amber-500/10 hover:text-amber-200 active:bg-amber-500/25 shadow-inner'
                      }`}
                  >
                    {isClear ? <span className="text-xs sm:text-sm font-sans font-bold">CLR</span> : isBack ? <Delete size={20} /> : key}
                  </button>
                );
              })}
            </div>

            <div className="text-center text-[10px] text-stone-500 font-mono mt-5 tracking-wider">
              KEYPAD OR PHYSICAL NUMPAD ENGAGED
            </div>

          </div>
        )}

      </main>

      {/* ====================================================================
          LAYER 4: FOOTER CHRONOGRAPH TELEMETRY
          ==================================================================== */}
      <footer className="relative z-20 w-full max-w-5xl flex items-center justify-between text-[10px] text-stone-500 font-mono tracking-widest py-1 px-2 border-t border-white/5">
        <div>BAR LODI ARCHITECTURE</div>
        <div className="hidden sm:inline">ANALOG PRECISION • TACTILE EXECUTION</div>
        <div>EST. 1938</div>
      </footer>

    </div>
  );
}