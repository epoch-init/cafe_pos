import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';

export default function Settings() {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pin !== confirmPin) return toast.error('PINs do not match!');
    if (pin.length !== 4) return toast.error('PIN must be exactly 4 digits.');

    try {
      await api.post('auth/change-pin/', { pin });
      toast.success('PIN successfully updated!');
      setPin('');
      setConfirmPin('');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to change PIN.');
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-4">
      <div className="bg-surface p-8 sm:p-10 rounded-[2.5rem] shadow-sm border border-border-light w-full max-w-md">

        <div className="w-16 h-16 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-sm border border-brand-orange/20">
          <KeyRound size={32} />
        </div>

        <h2 className="text-2xl font-bold text-center text-text-main mb-2">
          {t('change_pin')}
        </h2>
        <p className="text-text-muted text-center text-xs sm:text-sm mb-8">
          {t('change_pin_desc')}
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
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
              className="w-full p-4 bg-bg-main border-2 border-border-light rounded-2xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-2xl text-text-main shadow-sm transition-colors"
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
              className="w-full p-4 bg-bg-main border-2 border-border-light rounded-2xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-2xl text-text-main shadow-sm transition-colors"
              required
            />
          </div>

          <button
            type="submit"
            className="w-full bg-brand-orange hover:bg-brand-orange-hover text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md mt-6 text-sm"
          >
            <CheckCircle2 size={18} /> {t('update_pin')}
          </button>
        </form>

      </div>
    </div>
  );
}