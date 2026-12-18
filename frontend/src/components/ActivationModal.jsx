import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Copy, Check, RefreshCw, KeyRound, X, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import { generateQrSvg } from '../lib/qrGenerator';

export default function ActivationModal({ isOpen, onClose, onSuccess, triggerReason = "" }) {
  const { t } = useTranslation();
  const [drmStatus, setDrmStatus] = useState(null);
  const [activationKey, setActivationKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      fetchDrmStatus();
    }
  }, [isOpen]);

  const fetchDrmStatus = async () => {
    try {
      const res = await api.get('drm/status/');
      setDrmStatus(res.data);
    } catch (e) {
      toast.error('Failed to query hardware licensing status.');
    }
  };

  const handleRefreshNonce = async () => {
    try {
      const res = await api.post('drm/refresh-nonce/');
      setDrmStatus(res.data);
      toast.success('Generated fresh activation nonce.');
    } catch (e) {
      toast.error('Failed to refresh nonce.');
    }
  };

  const handleCopyCode = () => {
    if (!drmStatus) return;
    const textToCopy = `${drmStatus.machine_id}:${drmStatus.nonce}`;
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    toast.success('Machine Code copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleKeyChange = (e) => {
    let raw = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (raw.length > 16) raw = raw.slice(0, 16);
    const chunks = raw.match(/.{1,4}/g) || [];
    setActivationKey(chunks.join('-'));
  };

  const handleActivate = async (e) => {
    e.preventDefault();
    if (activationKey.replace(/-/g, '').length !== 16) {
      return toast.error('Activation key must be 16 characters.');
    }

    setLoading(true);
    try {
      const res = await api.post('drm/activate/', { activation_key: activationKey });
      toast.success(res.data.message || 'System activated successfully!');
      if (onSuccess) onSuccess();
      if (onClose) onClose();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid Activation Key.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const qrSvg = drmStatus ? generateQrSvg(drmStatus.qr_payload, 200) : '';

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[999] flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-surface p-6 sm:p-8 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-amber-500/30 scale-in-center relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-text-muted hover:text-text-main bg-bg-main border border-border-light rounded-full transition-colors"
        >
          <X size={18} />
        </button>

        <div className="text-center mb-5">
          <div className="w-14 h-14 bg-amber-500/10 text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-2 border border-brand-orange/30">
            <ShieldCheck size={28} />
          </div>
          <h2 className="text-xl font-bold text-text-main">Hardware License Activation</h2>

          {drmStatus?.is_cloned_db && (
            <div className="mt-2 p-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-left flex items-start gap-2">
              <AlertTriangle size={16} className="text-rose-500 shrink-0 mt-0.5" />
              <p className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold leading-relaxed">
                Database restored on a new machine. Please activate a license for this computer to unlock all preloaded menu items.
              </p>
            </div>
          )}

          <p className="text-xs text-text-muted mt-1.5">
            {triggerReason || 'Scan this QR code with the Mobile Activator app to unlock unlimited access.'}
          </p>
        </div>

        {/* QR Code Container */}
        <div className="bg-white p-4 rounded-2xl shadow-inner border border-stone-300 w-max mx-auto mb-4 flex flex-col items-center">
          <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <div className="text-[10px] text-stone-500 font-mono mt-1 font-bold">
            SCAN WITH ACTIVATOR CAMERA
          </div>
        </div>

        {/* Machine ID & One-Time Nonce Display */}
        <div className="bg-bg-main p-3.5 rounded-2xl border border-border-light mb-5 font-mono text-xs space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-text-muted">Machine ID:</span>
            <span className="font-bold text-text-main">{drmStatus?.machine_id}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-text-muted">One-Time Nonce:</span>
            <span className="font-bold text-brand-orange">{drmStatus?.nonce}</span>
          </div>

          <div className="flex gap-2 pt-2 border-t border-border-light">
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex-1 py-1.5 bg-surface border border-border-light rounded-lg text-[11px] font-bold text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 flex items-center justify-center gap-1.5 transition-colors"
            >
              {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy Code'}
            </button>
            <button
              type="button"
              onClick={handleRefreshNonce}
              className="px-3 py-1.5 bg-surface border border-border-light rounded-lg text-[11px] font-bold text-text-muted hover:text-text-main flex items-center justify-center gap-1.5 transition-colors"
              title="Generate new one-time nonce"
            >
              <RefreshCw size={13} />
            </button>
          </div>
        </div>

        {/* Key Entry Form */}
        <form onSubmit={handleActivate} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
              Enter 16-Character Activation Key
            </label>
            <input
              type="text"
              required
              placeholder="XXXX-XXXX-XXXX-XXXX"
              value={activationKey}
              onChange={handleKeyChange}
              className="w-full p-3 bg-bg-main border-2 border-border-light rounded-xl outline-none focus:border-brand-orange text-center font-mono font-extrabold text-base tracking-widest text-brand-orange shadow-inner"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-brand-orange hover:bg-brand-orange-hover text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30 active:scale-95 transition-all disabled:opacity-50"
          >
            <KeyRound size={16} /> {loading ? 'Verifying Hardware...' : 'Activate Lifetime License'}
          </button>
        </form>

      </div>
    </div>
  );
}