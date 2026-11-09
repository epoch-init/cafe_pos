import { useState, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';

export default function ManageTables() {
  const [tables, setTables] = useState([]);
  const [name, setName] = useState('');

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
      <h1 className="text-2xl font-bold mb-6">Floor Tables</h1>

      <form onSubmit={handleAdd} className="flex gap-3 mb-8 bg-surface p-4 rounded-2xl shadow-sm border border-border-light">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Table Identifier (e.g. 1, 2, VIP A)..."
          className="flex-1 bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange"
        />
        <button type="submit" className="bg-brand-orange text-white px-6 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center gap-2">
          <Plus size={18} /> Add Table
        </button>
      </form>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {tables.map(table => (
          <div key={table.id} className="bg-surface rounded-2xl p-6 shadow-sm border border-border-light flex flex-col items-center justify-center relative">
            <button
              onClick={() => handleDelete(table.id, table.status)}
              className="absolute top-2 right-2 text-text-muted hover:text-red-500 p-1"
            >
              <Trash2 size={16} />
            </button>
            <span className="text-3xl font-serif font-bold mb-2">{table.name}</span>
            <span className={`text-xs font-bold px-2 py-1 rounded-md ${table.status === 'free' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
              {table.status.toUpperCase()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}