import { useState, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Categories() {
  const { user } = useAuthStore();
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');

  const isSuperAdmin = user?.role === 'superadmin' || user?.is_superuser;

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
      await api.post('categories/', { name, active: true });
      toast.success('Category added');
      setName('');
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
        <h1 className="text-2xl font-bold text-text-main">Menu Categories</h1>
        <p className="text-text-muted text-sm">
          {isSuperAdmin ? 'Organize food and drink stations' : 'Station groupings (Read-only for Admin)'}
        </p>
      </div>

      {isSuperAdmin && (
        <form onSubmit={handleAdd} className="flex gap-3 mb-8 bg-surface p-4 rounded-2xl shadow-sm border border-border-light">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New Category Name..."
            className="flex-1 bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-text-main"
          />
          <button type="submit" className="bg-brand-orange text-white px-6 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center gap-2">
            <Plus size={18} /> Add
          </button>
        </form>
      )}

      <div className="bg-surface rounded-2xl shadow-sm border border-border-light overflow-hidden">
        {categories.map(cat => (
          <div key={cat.id} className="flex justify-between items-center p-4 border-b border-border-light last:border-0 hover:bg-gray-50">
            <span className="font-bold text-lg text-text-main">{cat.name}</span>
            {isSuperAdmin && (
              <button onClick={() => handleDelete(cat.id)} className="text-red-500 p-2 hover:bg-red-50 rounded-lg">
                <Trash2 size={18} />
              </button>
            )}
          </div>
        ))}
        {categories.length === 0 && <div className="p-8 text-center text-text-muted">No categories yet.</div>}
      </div>
    </div>
  );
}