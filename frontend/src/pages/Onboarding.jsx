import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2, ShieldCheck, Rocket, ArrowRight, ArrowLeft,
  Check, Sparkles, Lock, Image as ImageIcon, Upload, CreditCard
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import useVenueStore from '../store/venueStore';

export default function Onboarding() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const login = useAuthStore((state) => state.login);
  const setVenueDetails = useVenueStore((state) => state.setVenueDetails);

  useEffect(() => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
  }, []);

  // Step 1: Venue, Operations & Appearance
  const [venueName, setVenueName] = useState('');
  const [footerText, setFooterText] = useState('Thank you for dining with us!');
  const [backgroundFile, setBackgroundFile] = useState(null);
  const [bgPreview, setBgPreview] = useState(null);
  const [autoSettleOrders, setAutoSettleOrders] = useState(true);
  const [printPriceOnKot, setPrintPriceOnKot] = useState(true);

  // Step 2: Super-Admin Credentials
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleBackgroundChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setBackgroundFile(file);
      setBgPreview(URL.createObjectURL(file));
    }
  };

  const handleNextStep = (e) => {
    e.preventDefault();
    if (step === 1) {
      if (!venueName.trim()) return toast.error('Please enter the name of your establishment.');
      setStep(2);
    } else if (step === 2) {
      if (!username.trim() || !password.trim()) return toast.error('Username and password are required.');
      if (password.length < 6) return toast.error('Password must be at least 6 alphanumeric characters.');
      if (password !== confirmPassword) return toast.error('Passwords do not match.');
      setStep(3);
    }
  };

  const handleCompleteSetup = async () => {
    setLoading(true);
    try {
      const payload = new FormData();
      payload.append('venue_name', venueName.trim());
      payload.append('footer_text', footerText.trim());
      payload.append('auto_settle_orders', autoSettleOrders ? 'true' : 'false');
      payload.append('print_price_on_kot', printPriceOnKot ? 'true' : 'false');
      payload.append('username', username.trim());
      payload.append('password', password);
      if (backgroundFile instanceof File) {
        payload.append('login_background', backgroundFile);
      }

      const res = await api.post('setup/initialize/', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setVenueDetails({
        venueName: res.data.venue_name,
        footerText: res.data.footer_text,
        loginBackground: res.data.login_background,
        printerTarget: res.data.printer_target,
        autoPrintReceipt: res.data.auto_print_receipt,
        autoSettleOrders: res.data.auto_settle_orders,
        printPriceOnKot: res.data.print_price_on_kot,
        isSetupCompleted: res.data.is_setup_completed
      });

      login(res.data.access);
      localStorage.setItem('refresh_token', res.data.refresh);

      toast.success(`Welcome to ${venueName}! System is ready.`);
      navigate('/');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Initialization failed. Please check inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden flex flex-col items-center justify-between p-4 sm:p-8 bg-[#090807] text-stone-100 select-none">

      <div
        className="absolute inset-0 bg-cover bg-center opacity-15 pointer-events-none scale-105 transition-all duration-500"
        style={{ backgroundImage: `url('${bgPreview || '/background.jpg'}')` }}
      />
      <div className="absolute top-1/4 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-500/30 to-transparent pointer-events-none animate-anamorphic" />
      <div className="absolute -top-32 -left-32 w-96 h-96 bg-amber-600/15 rounded-full blur-[140px] pointer-events-none animate-ambient" />

      <header className="relative z-10 w-full max-w-4xl flex items-center justify-between py-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-orange to-amber-700 flex items-center justify-center font-serif font-extrabold text-white text-lg shadow-md border border-brand-orange/30">
            ZP
          </div>
          <div>
            <div className="font-bold text-sm tracking-wide flex items-center gap-2">
              ZEMEN POS <span className="text-[9px] text-brand-orange font-mono tracking-widest px-1.5 py-0.5 rounded bg-brand-orange-light border border-brand-orange/25">SETUP</span>
            </div>
            <div className="text-[10px] text-text-muted tracking-wider font-mono">INITIAL SYSTEM CONFIGURATION</div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`w-8 h-8 rounded-full flex items-center justify-center font-mono text-xs font-bold transition-all ${step === s
                ? 'bg-brand-orange text-white ring-4 ring-brand-orange/20 shadow-md'
                : step > s
                  ? 'bg-emerald-500 text-white'
                  : 'bg-white/10 text-stone-500'
                }`}
            >
              {step > s ? <Check size={14} /> : s}
            </div>
          ))}
        </div>
      </header>

      <main className="relative z-10 my-auto w-full max-w-xl">
        <div className="glass-vault rounded-[2.5rem] p-6 sm:p-9 shadow-[0_35px_120px_rgba(0,0,0,0.95)] border border-amber-500/25 scale-in-vault flex flex-col">

          {/* STEP 1: VENUE IDENTITY, OPERATIONS & WALLPAPER */}
          {step === 1 && (
            <form onSubmit={handleNextStep} className="space-y-4">
              <div className="text-center mb-4">
                <div className="w-14 h-14 bg-amber-500/10 text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-2 border border-amber-500/20 shadow-md">
                  <Building2 size={28} />
                </div>
                <h1 className="text-2xl font-bold text-stone-100">Establishment & Operations</h1>
                <p className="text-xs text-text-muted mt-0.5">Customize your venue name, service flow, and login wallpaper.</p>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Place / Venue Name *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={venueName}
                  onChange={(e) => setVenueName(e.target.value)}
                  placeholder="e.g. Red Sea Bistro, Massawa Lounge, Asmara Grill"
                  className="w-full p-3.5 bg-stone-900/80 border border-white/10 rounded-xl outline-none focus:border-brand-orange text-base font-bold text-stone-100 shadow-inner"
                />
              </div>

              {/* Operations Quick Toggles */}
              <div className="p-3 bg-stone-900/80 border border-white/10 rounded-xl space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="ob-auto-settle"
                    checked={autoSettleOrders}
                    onChange={(e) => setAutoSettleOrders(e.target.checked)}
                    className="w-4 h-4 accent-brand-orange cursor-pointer"
                  />
                  <label htmlFor="ob-auto-settle" className="text-xs font-semibold text-stone-200 cursor-pointer">
                    Enable Pay-as-You-Go Mode (Upfront Payment on Order)
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="ob-kot-price"
                    checked={printPriceOnKot}
                    onChange={(e) => setPrintPriceOnKot(e.target.checked)}
                    className="w-4 h-4 accent-brand-orange cursor-pointer"
                  />
                  <label htmlFor="ob-kot-price" className="text-xs font-semibold text-stone-200 cursor-pointer">
                    Print Item Prices on Kitchen Order Tickets (KOT)
                  </label>
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Receipt Footer Message
                </label>
                <input
                  type="text"
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  placeholder="e.g. Thank you for dining with us! Come again."
                  className="w-full p-3 bg-stone-900/80 border border-white/10 rounded-xl outline-none focus:border-brand-orange text-xs text-stone-300 shadow-inner"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Login Screen Wallpaper (Optional)
                </label>
                <div className="flex items-center gap-3 p-3 bg-stone-900/70 border border-dashed border-white/15 rounded-2xl">
                  <div className="w-16 h-12 rounded-xl bg-stone-800 border border-white/10 overflow-hidden flex items-center justify-center shrink-0">
                    {bgPreview ? (
                      <img src={bgPreview} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={20} className="text-stone-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <input
                      type="file"
                      accept="image/*"
                      id="bg-upload-input"
                      onChange={handleBackgroundChange}
                      className="hidden"
                    />
                    <label
                      htmlFor="bg-upload-input"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold cursor-pointer transition-colors text-stone-200"
                    >
                      <Upload size={13} /> {bgPreview ? 'Change Wallpaper' : 'Select Image File'}
                    </label>
                    <p className="text-[10px] text-text-muted mt-1 truncate">
                      {backgroundFile ? backgroundFile.name : 'Defaults to classic architecture wallpaper if empty.'}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-4 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 transition-all active:scale-95 mt-2"
              >
                Continue <ArrowRight size={18} />
              </button>
            </form>
          )}

          {/* STEP 2: SUPER-ADMIN CREDENTIALS */}
          {step === 2 && (
            <form onSubmit={handleNextStep} className="space-y-4">
              <div className="text-center mb-4">
                <div className="w-14 h-14 bg-purple-500/10 text-purple-400 rounded-2xl flex items-center justify-center mx-auto mb-2 border border-purple-500/20 shadow-md">
                  <ShieldCheck size={28} />
                </div>
                <h1 className="text-2xl font-bold text-stone-100">Create Master Super-Admin</h1>
                <p className="text-xs text-text-muted mt-0.5">
                  Master owner account with alphanumeric password. Hidden from the staff PIN grid.
                </p>
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  Super-Admin Username *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. owner, master, admin"
                  className="w-full p-3 bg-stone-900/80 border border-white/10 rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-stone-100"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                    Alphanumeric Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full p-3 bg-stone-900/80 border border-white/10 rounded-xl outline-none focus:border-brand-orange text-xs text-stone-100"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                    Confirm Password *
                  </label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full p-3 bg-stone-900/80 border border-white/10 rounded-xl outline-none focus:border-brand-orange text-xs text-stone-100"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex-1 py-3.5 bg-stone-900 text-stone-400 rounded-xl font-bold hover:bg-stone-800 transition-colors flex items-center justify-center gap-2 border border-white/5 text-sm"
                >
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  type="submit"
                  className="flex-[2] py-3.5 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 transition-all active:scale-95"
                >
                  Review Summary <ArrowRight size={18} />
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: REVIEW & LAUNCH */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="text-center mb-3">
                <div className="w-14 h-14 bg-emerald-500/10 text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-2 border border-emerald-500/20 shadow-md">
                  <Rocket size={28} />
                </div>
                <h1 className="text-2xl font-bold text-stone-100">Ready for Launch</h1>
                <p className="text-xs text-text-muted mt-0.5">Review your configuration before launching the POS terminal.</p>
              </div>

              <div className="bg-stone-900/70 border border-white/10 rounded-2xl p-4 divide-y divide-white/5 text-xs font-mono space-y-2">
                <div className="flex justify-between pb-2">
                  <span className="text-text-muted">ESTABLISHMENT:</span>
                  <span className="font-bold text-amber-300 text-sm">{venueName}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-text-muted">PAYMENT WORKFLOW:</span>
                  <span className="text-emerald-400 font-bold">{autoSettleOrders ? 'Pay-as-You-Go (Instant)' : 'Traditional Tab'}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-text-muted">KOT PRICING:</span>
                  <span className="text-stone-300">{printPriceOnKot ? 'Prices & Total on KOT' : 'Items Only'}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="text-text-muted">SUPER-ADMIN:</span>
                  <span className="font-bold text-emerald-400">{username}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-text-muted">SECURITY:</span>
                  <span className="text-stone-400 flex items-center gap-1"><Lock size={12} /> Alphanumeric (Hashed)</span>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={loading}
                  className="flex-1 py-3.5 bg-stone-900 text-stone-400 rounded-xl font-bold hover:bg-stone-800 transition-colors flex items-center justify-center gap-2 border border-white/5 text-sm"
                >
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  type="submit"
                  onClick={handleCompleteSetup}
                  disabled={loading}
                  className="flex-[2] py-4 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold text-base flex items-center justify-center gap-2 shadow-xl shadow-brand-orange/30 transition-all active:scale-95 disabled:opacity-50"
                >
                  <Sparkles size={20} /> {loading ? 'Initializing...' : 'Launch Terminal'}
                </button>
              </div>
            </div>
          )}

        </div>
      </main>

      <footer className="relative z-10 w-full text-center text-xs text-stone-500 font-mono tracking-wider py-2">
        HOSPITALITY POS ARCHITECTURE • UNIVERSAL ONBOARDING ENGINE
      </footer>

    </div>
  );
}
