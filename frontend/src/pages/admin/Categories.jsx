import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Categories() {
  const { t, i18n } = useTranslation();
  const { user } = useAuthStore();
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [nameTi, setNameTi] = useState('');

  // Super-Admins, Admins, and Cashiers have full CRUD access over categories
  const canManageCategories = ['superadmin', 'admin', 'cashier'].includes(user?.role) || user?.is_superuser;
  const isTigrinya = i18n.language === 'ti';

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    const res = await api.get('categories/');
    setCategories(res.data);
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post('categories/', {
        name: name.trim(),
        name_ti: nameTi.trim() || null,
        active: true
      });
      toast.success('Category added');
      setName('');
      setNameTi('');
      fetchCategories();
    } catch (error) {
      toast.error('Error adding category');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete category?')) return;
    try {
      await api.delete(`categories/${id}/`);
      toast.success('Category deleted');
      fetchCategories();
    } catch (error) {
      toast.error('Error deleting category (It might be in use)');
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text-main">{t('menu_categories')}</h1>
        <p className="text-text-muted text-sm">{t('categories_desc')}</p>
      </div>

      {canManageCategories && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-5 gap-3 mb-8 bg-surface p-4 rounded-2xl shadow-sm border border-border-light">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category (EN) *"
            className="sm:col-span-2 bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-sm font-semibold text-text-main"
          />
          <input
            type="text"
            value={nameTi}
            onChange={(e) => setNameTi(e.target.value)}
            placeholder="ምድብ (ትግርኛ - እንተደሊኹም)"
            className="sm:col-span-2 bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-sm text-text-main"
          />
          <button type="submit" className="bg-brand-orange text-white px-4 py-3 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center justify-center gap-2 text-sm shadow-sm transition-all active:scale-95">
            <Plus size={18} /> {t('add')}
          </button>
        </form>
      )}

      <div className="bg-surface rounded-2xl shadow-sm border border-border-light overflow-hidden">
        {categories.map(cat => (
          <div key={cat.id} className="flex justify-between items-center p-4 border-b border-border-light last:border-0 hover:bg-gray-50 dark:hover:bg-stone-800/40">
            <div>
              <span className="font-bold text-base text-text-main">
                {(isTigrinya && cat.name_ti) ? cat.name_ti : cat.name}
              </span>
              {cat.name_ti && (
                <span className="text-xs text-text-muted ml-2">({isTigrinya ? cat.name : cat.name_ti})</span>
              )}
            </div>
            {canManageCategories && (
              <button onClick={() => handleDelete(cat.id)} className="text-red-500 p-2 hover:bg-red-50 rounded-lg">
                <Trash2 size={18} />
              </button>
            )}
          </div>
        ))}
        {categories.length === 0 && <div className="p-8 text-center text-text-muted text-sm">{t('no_categories')}</div>}
      </div>
    </div>
  );
}