import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyRound, CheckCircle2, Building2, Image as ImageIcon,
  Upload, Save, Sparkles, ShieldCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';
import useVenueStore from '../store/venueStore';

export default function Settings() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const { venueName, footerText, loginBackground, setVenueDetails } = useVenueStore();

  const isSuperAdmin = user?.role === 'superadmin' || user?.is_superuser === true;

  // PIN Form State
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinLoading, setPinLoading] = useState(false);

  // Super-Admin Venue Settings State
  const [formVenueName, setFormVenueName] = useState(venueName || '');
  const [formFooterText, setFormFooterText] = useState(footerText || '');
  const [newBgFile, setNewBgFile] = useState(null);
  const [bgPreview, setBgPreview] = useState(loginBackground || null);
  const [venueLoading, setVenueLoading] = useState(false);

  useEffect(() => {
    setFormVenueName(venueName || '');
    setFormFooterText(footerText || '');
    setBgPreview(loginBackground || null);
  }, [venueName, footerText, loginBackground]);

  const handlePinSubmit = async (e) => {
    e.preventDefault();
    if (pin !== confirmPin) return toast.error('PINs do not match!');
    if (pin.length !== 4) return toast.error('PIN must be exactly 4 digits.');

    setPinLoading(true);
    try {
      await api.post('auth/change-pin/', { pin });
      toast.success('PIN successfully updated!');
      setPin('');
      setConfirmPin('');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to change PIN.');
    } finally {
      setPinLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setNewBgFile(file);
      setBgPreview(URL.createObjectURL(file));
    }
  };

  const handleVenueSubmit = async (e) => {
    e.preventDefault();
    if (!formVenueName.trim()) return toast.error('Establishment name is required.');

    setVenueLoading(true);
    try {
      const payload = new FormData();
      payload.append('venue_name', formVenueName.trim());
      payload.append('footer_text', formFooterText.trim());
      if (newBgFile instanceof File) {
        payload.append('login_background', newBgFile);
      }

      const res = await api.patch('setup/settings/', payload, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      // Update store strictly from database response
      setVenueDetails({
        venueName: res.data.venue_name,
        footerText: res.data.footer_text,
        loginBackground: res.data.login_background,
        isSetupCompleted: res.data.is_setup_completed
      });
      setNewBgFile(null);
      toast.success('Venue configuration & login wallpaper updated!');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to update venue configuration.');
    } finally {
      setVenueLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center p-4 sm:p-8 overflow-y-auto">
      <div className="w-full max-w-2xl space-y-8">

        {/* SECTION 1: SUPER-ADMIN VENUE & LOGIN APPEARANCE CONFIGURATION */}
        {isSuperAdmin && (
          <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] shadow-sm border border-border-light">
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-light">
              <div className="w-12 h-12 bg-amber-500/10 text-brand-orange rounded-2xl flex items-center justify-center shrink-0 border border-brand-orange/20">
                <Building2 size={24} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-text-main">{t('venue_appearance') || 'Venue & Appearance'}</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                    Master Admin
                  </span>
                </div>
                <p className="text-text-muted text-xs mt-0.5">Edit venue branding, receipt notes, and the login screen wallpaper.</p>
              </div>
            </div>

            <form onSubmit={handleVenueSubmit} className="space-y-5">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Establishment / Place Name *
                </label>
                <input
                  type="text"
                  required
                  value={formVenueName}
                  onChange={(e) => setFormVenueName(e.target.value)}
                  className="w-full p-3.5 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange font-bold text-sm text-text-main"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  Receipt Footer Message
                </label>
                <input
                  type="text"
                  value={formFooterText}
                  onChange={(e) => setFormFooterText(e.target.value)}
                  className="w-full p-3.5 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs text-text-main font-mono"
                />
              </div>

              {/* Login Background Wallpaper Field */}
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                  {t('login_background') || 'Login Screen Wallpaper'}
                </label>
                <div className="flex items-center gap-4 p-4 bg-bg-main border border-dashed border-border-light rounded-2xl">
                  <div className="w-24 h-16 rounded-xl bg-stone-800 border border-border-light overflow-hidden flex items-center justify-center shrink-0 shadow-sm relative">
                    {bgPreview ? (
                      <img src={bgPreview} alt="Wallpaper Preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon size={24} className="text-stone-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <input
                      type="file"
                      accept="image/*"
                      id="settings-bg-upload"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <label
                      htmlFor="settings-bg-upload"
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface hover:bg-gray-100 dark:hover:bg-stone-800 text-xs font-bold border border-border-light cursor-pointer transition-colors text-text-main shadow-sm"
                    >
                      <Upload size={14} /> {t('upload_background') || 'Upload New Wallpaper'}
                    </label>
                    <p className="text-[11px] text-text-muted mt-1 truncate">
                      {newBgFile ? newBgFile.name : 'Upload high-resolution landscape photo for the login screen.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={venueLoading}
                  className="px-6 py-3.5 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold flex items-center gap-2 shadow-md shadow-brand-orange/20 transition-all active:scale-95 text-xs disabled:opacity-50"
                >
                  <Save size={16} /> {venueLoading ? 'Saving...' : (t('save_settings') || 'Save Venue Settings')}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* SECTION 2: PERSONAL PIN CHANGE (AVAILABLE TO ALL LOGGED-IN STAFF) */}
        <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] shadow-sm border border-border-light">
          <div className="flex items-center gap-3 mb-6 pb-4 border-b border-border-light">
            <div className="w-12 h-12 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center shrink-0 border border-brand-orange/20">
              <KeyRound size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-text-main">{t('change_pin')}</h2>
              <p className="text-text-muted text-xs mt-0.5">{t('change_pin_desc')}</p>
            </div>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4 max-w-md mx-auto">
            <div>
              <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                {t('new_pin')}
              </label>
              <input
                type="password"
                maxLength="4"
                pattern="\d{4}"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="w-full p-3.5 bg-bg-main border-2 border-border-light rounded-2xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-xl text-text-main shadow-inner transition-colors"
                required
              />
            </div>

            <div>
              <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">
                {t('confirm_new_pin')}
              </label>
              <input
                type="password"
                maxLength="4"
                pattern="\d{4}"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                className="w-full p-3.5 bg-bg-main border-2 border-border-light rounded-2xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-xl text-text-main shadow-inner transition-colors"
                required
              />
            </div>

            <button
              type="submit"
              disabled={pinLoading}
              className="w-full bg-brand-orange hover:bg-brand-orange-hover text-white py-3.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md mt-4 text-xs disabled:opacity-50"
            >
              <CheckCircle2 size={16} /> {pinLoading ? 'Updating...' : t('update_pin')}
            </button>
          </form>
        </div>

      </div>
    </div>
  );
}