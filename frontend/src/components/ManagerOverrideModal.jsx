import { useState } from 'react';
import { ShieldAlert, X, Delete } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';

export default function ManagerOverrideModal({ isOpen, onClose, onAuthorized, actionName = "this action" }) {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleKeyClick = (key) => {
    if (key === 'clear') setPin('');
    else if (key === 'backspace') setPin(prev => prev.slice(0, -1));
    else if (pin.length < 4) {
      const newPin = pin + key;
      setPin(newPin);
      if (newPin.length === 4) verifyPin(newPin); // Auto-submit at 4 digits
    }
  };

  const verifyPin = async (submittedPin) => {
    setLoading(true);
    try {
      // Calls the endpoint we built in Phase 8.1
      await api.post('auth/verify-manager/', { pin: submittedPin });
      toast.success('Manager Authorized');
      onAuthorized();
      onClose();
    } catch (error) {
      toast.error('Invalid Manager PIN');
      setPin('');
    } finally {
      setLoading(false);
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace'];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-8 rounded-3xl w-full max-w-sm shadow-2xl border border-border-light flex flex-col scale-in-center relative">

        <button onClick={onClose} className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 rounded-full transition-colors">
          <X size={20} />
        </button>

        <div className="text-center mb-6 mt-2">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center text-red-600 mx-auto mb-3">
            <ShieldAlert size={32} />
          </div>
          <h2 className="text-xl font-bold text-text-main">Manager Approval</h2>
          <p className="text-text-muted text-sm mt-1">A manager PIN is required to authorize {actionName}.</p>
        </div>

        <div className="flex justify-center gap-3 mb-8">
          {[...Array(4)].map((_, i) => (
            <div key={i} className={`w-4 h-4 rounded-full transition-colors ${i < pin.length ? 'bg-red-500' : 'bg-gray-200'}`} />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3">
          {keys.map((key) => (
            <button
              key={key} type="button" onClick={() => handleKeyClick(key)} disabled={loading}
              className={`p-5 rounded-2xl font-bold text-2xl transition-all duration-200 active:scale-95 flex items-center justify-center shadow-sm border ${key === 'clear' ? 'bg-red-50 border-red-100 text-red-500' : key === 'backspace' ? 'bg-gray-50 border-gray-200 text-text-muted' : 'bg-bg-main border-border-light text-text-main hover:bg-gray-100'
                }`}
            >
              {key === 'clear' ? 'C' : key === 'backspace' ? <Delete size={24} /> : key}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}