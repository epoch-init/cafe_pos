import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, History, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function ManageTables() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [tables, setTables] = useState([]);
  const [name, setName] = useState('');

  // Admins and Superadmins have table management privileges
  const canManageTables = ['superadmin', 'admin'].includes(user?.role) || user?.is_superuser;

  useEffect(() => {
    fetchTables();
  }, []);

  const fetchTables = async () => {
    try {
      const res = await api.get('tables/');
      setTables(res.data);
    } catch (e) {
      toast.error('Failed to load tables');
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post('tables/', { name: name.trim(), status: 'free' });
      toast.success('Table added');
      setName('');
      fetchTables();
    } catch (error) {
      toast.error('Error adding table');
    }
  };

  const handleDelete = async (e, id, status, tName) => {
    e.stopPropagation();
    if (status !== 'free') return toast.error("Cannot delete an occupied table!");
    if (!window.confirm(`Delete table "${tName}"?`)) return;
    try {
      await api.delete(`tables/${id}/`);
      toast.success('Table deleted');
      fetchTables();
    } catch (error) {
      toast.error('Error deleting table');
    }
  };

  return (
    <div className="max-w-5xl mx-auto h-full flex flex-col space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-main">{t('floor_tables')}</h1>
          <p className="text-text-muted text-xs sm:text-sm mt-0.5">
            {t('floor_desc') || 'Configure dining floor layout, inspect history, and manage tables'}
          </p>
        </div>

        <span className="text-xs text-text-muted font-mono bg-surface px-3 py-1.5 rounded-xl border border-border-light shadow-sm">
          {tables.length} Tables Registered
        </span>
      </div>

      {canManageTables && (
        <form onSubmit={handleAdd} className="flex gap-3 bg-surface p-4 rounded-2xl shadow-sm border border-border-light">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('table_placeholder')}
            className="flex-1 bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-sm text-text-main font-bold shadow-inner"
          />
          <button type="submit" className="bg-brand-orange text-white px-6 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center gap-2 text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all">
            <Plus size={18} /> {t('add_table')}
          </button>
        </form>
      )}

      {/* Interactive Table Grid: Click any card to inspect its full order history and turnover */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {tables.map(table => {
          const isFree = table.status === 'free';
          return (
            <div
              key={table.id}
              onClick={() => navigate(`/admin/floor/${table.id}`)}
              className="bg-surface rounded-2xl p-5 shadow-sm border border-border-light hover:border-brand-orange flex flex-col items-center justify-between relative cursor-pointer group hover:-translate-y-1 hover:shadow-lg transition-all active:scale-95"
              title="Click to view full order history & audit for this table"
            >
              {canManageTables && isFree && (
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, table.id, table.status, table.name)}
                  className="absolute top-2.5 right-2.5 text-text-muted hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 p-1.5 rounded-lg transition-colors z-10"
                  title="Delete table"
                >
                  <Trash2 size={15} />
                </button>
              )}

              <div className="w-12 h-12 rounded-2xl bg-bg-main border border-border-light flex items-center justify-center font-serif text-2xl font-bold text-text-main group-hover:text-brand-orange group-hover:scale-110 transition-all mb-2 mt-1">
                {table.name}
              </div>

              <div className="flex flex-col items-center gap-1 my-1">
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${isFree ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>
                  {isFree ? t('free').toUpperCase() : `${parseFloat(table.running_total).toFixed(2)} Nfk`}
                </span>
                {!isFree && table.opener_username && (
                  <span className="text-[10px] text-text-muted font-mono truncate max-w-[110px]">
                    @{table.opener_username}
                  </span>
                )}
              </div>

              <div className="w-full pt-2.5 mt-2 border-t border-border-light flex items-center justify-between text-[11px] font-bold text-brand-orange">
                <span className="flex items-center gap-1 font-mono text-[10px] text-text-muted group-hover:text-brand-orange transition-colors">
                  <History size={12} /> {t('history') || 'History'}
                </span>
                <ChevronRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </div>
          );
        })}
      </div>

      {tables.length === 0 && (
        <div className="p-12 text-center text-text-muted font-mono text-sm bg-surface rounded-3xl border border-dashed border-border-light">
          No dining tables configured yet. Use the form above to add your first table.
        </div>
      )}
    </div>
  );
}