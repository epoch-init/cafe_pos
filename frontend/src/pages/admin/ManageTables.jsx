import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function ManageTables() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const [tables, setTables] = useState([]);
  const [name, setName] = useState('');

  // Admins and Superadmins have identical table layout privileges
  const canManageTables = ['superadmin', 'admin'].includes(user?.role) || user?.is_superuser;

  useEffect(() => {
    fetchTables();
  }, []);

  const fetchTables = async () => {
    const res = await api.get('tables/');
    setTables(res.data);
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post('tables/', { name, status: 'free' });
      toast.success('Table added');
      setName('');
      fetchTables();
    } catch (error) {
      toast.error('Error adding table');
    }
  };

  const handleDelete = async (id, status) => {
    if (status !== 'free') return toast.error("Cannot delete an occupied table!");
    if (!window.confirm('Delete table?')) return;
    try {
      await api.delete(`tables/${id}/`);
      toast.success('Table deleted');
      fetchTables();
    } catch (error) {
      toast.error('Error deleting table');
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text-main">{t('floor_tables')}</h1>
        <p className="text-text-muted text-sm">{t('floor_desc')}</p>
      </div>

      {canManageTables && (
        <form onSubmit={handleAdd} className="flex gap-3 mb-8 bg-surface p-4 rounded-2xl shadow-sm border border-border-light">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('table_placeholder')}
            className="flex-1 bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-sm text-text-main font-bold"
          />
          <button type="submit" className="bg-brand-orange text-white px-6 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center gap-2 text-sm shadow-sm">
            <Plus size={18} /> {t('add_table')}
          </button>
        </form>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {tables.map(table => (
          <div key={table.id} className="bg-surface rounded-2xl p-6 shadow-sm border border-border-light flex flex-col items-center justify-center relative">
            {canManageTables && (
              <button
                onClick={() => handleDelete(table.id, table.status)}
                className="absolute top-2 right-2 text-text-muted hover:text-red-500 p-1"
              >
                <Trash2 size={16} />
              </button>
            )}
            <span className="text-3xl font-serif font-bold mb-2 text-text-main">{table.name}</span>
            <span className={`text-xs font-bold px-2 py-1 rounded-md ${table.status === 'free' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
              {table.status === 'free' ? t('free').toUpperCase() : t('occupied').toUpperCase()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}