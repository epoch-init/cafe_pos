import { useState } from 'react';
import { KeyRound, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';

export default function Settings() {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pin !== confirmPin) return toast.error('PINs do not match!');
    if (pin.length !== 4) return toast.error('PIN must be 4 digits.');

    try {
      await api.post('auth/change-pin/', { pin });
      toast.success('PIN successfully changed!');
      setPin('');
      setConfirmPin('');
    } catch (error) {
      toast.error('Failed to change PIN.');
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center bg-bg-main p-6">
      <div className="bg-surface p-8 rounded-3xl shadow-sm border border-border-light w-full max-w-md">
        <div className="w-16 h-16 bg-brand-orange-light text-brand-orange rounded-full flex items-center justify-center mx-auto mb-6">
          <KeyRound size={32} />
        </div>
        <h2 className="text-2xl font-bold text-center text-text-main mb-2">Change Your PIN</h2>
        <p className="text-text-muted text-center text-sm mb-8">Set a new 4-digit PIN for quick login access.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-sm font-bold text-text-muted">New PIN</label>
            <input
              type="password"
              maxLength="4"
              pattern="\d{4}"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-full p-4 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-xl"
              required
            />
          </div>
          <div>
            <label className="text-sm font-bold text-text-muted">Confirm New PIN</label>
            <input
              type="password"
              maxLength="4"
              pattern="\d{4}"
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value)}
              className="w-full p-4 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange tracking-[1em] text-center font-bold text-xl"
              required
            />
          </div>
          <button type="submit" className="w-full bg-brand-orange hover:bg-brand-orange-hover text-white py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all active:scale-95 shadow-md mt-4">
            <CheckCircle2 size={20} /> Update PIN
          </button>
        </form>
      </div>
    </div>
  );
}