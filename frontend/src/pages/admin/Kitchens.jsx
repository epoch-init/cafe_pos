import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Kitchens() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const [kitchens, setKitchens] = useState([]);
  const [name, setName] = useState('');
  const [printerTarget, setPrinterTarget] = useState('');

  // Admins and Superadmins have identical kitchen management privileges
  const canManageKitchens = ['superadmin', 'admin'].includes(user?.role) || user?.is_superuser;

  useEffect(() => {
    fetchKitchens();
  }, []);

  const fetchKitchens = async () => {
    try {
      const res = await api.get('kitchens/');
      setKitchens(res.data);
    } catch (e) {
      toast.error('Failed to load kitchens');
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post('kitchens/', {
        name: name.trim(),
        printer_target: printerTarget.trim(),
        active: true
      });
      toast.success('Kitchen station added!');
      setName('');
      setPrinterTarget('');
      fetchKitchens();
    } catch (e) {
      toast.error('Error adding kitchen station');
    }
  };

  const handleDelete = async (id, kName) => {
    if (!window.confirm(`Delete station "${kName}"?`)) return;
    try {
      await api.delete(`kitchens/${id}/`);
      toast.success('Kitchen deleted');
      fetchKitchens();
    } catch (e) {
      toast.error('Cannot delete kitchen currently associated with products');
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text-main">{t('kitchen_stations')}</h1>
        <p className="text-text-muted text-sm">{t('kitchen_desc')}</p>
      </div>

      {canManageKitchens && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-8 bg-surface p-4 rounded-2xl shadow-sm border border-border-light">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('station_name')}
            required
            className="bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-xs sm:text-sm font-semibold text-text-main"
          />
          <input
            type="text"
            value={printerTarget}
            onChange={(e) => setPrinterTarget(e.target.value)}
            placeholder={t('printer_identifier')}
            className="bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-xs sm:text-sm text-text-main"
          />
          <button type="submit" className="bg-brand-orange text-white px-6 py-3 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95 text-xs sm:text-sm">
            <Plus size={18} /> {t('add_station')}
          </button>
        </form>
      )}

      <div className="bg-surface rounded-2xl shadow-sm border border-border-light overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase tracking-wider">
              <th className="p-4 font-semibold">{t('station_name')}</th>
              <th className="p-4 font-semibold">{t('printer_identifier')}</th>
              {canManageKitchens && <th className="p-4 font-semibold text-right">{t('actions')}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-light">
            {kitchens.map(k => (
              <tr key={k.id} className="hover:bg-gray-50 dark:hover:bg-stone-800 transition-colors">
                <td className="p-4 font-bold text-text-main">{k.name}</td>
                <td className="p-4 text-text-muted font-mono text-xs flex items-center gap-1.5">
                  <Printer size={14} className="text-brand-orange" />
                  {k.printer_target || 'Default'}
                </td>
                {canManageKitchens && (
                  <td className="p-4 text-right">
                    <button onClick={() => handleDelete(k.id, k.name)} className="text-red-500 p-2 hover:bg-red-50 rounded-lg transition-colors">
                      <Trash2 size={18} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {kitchens.length === 0 && (
              <tr><td colSpan={canManageKitchens ? "3" : "2"} className="p-8 text-center text-text-muted text-xs">{t('no_kitchens')}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}