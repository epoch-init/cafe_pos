import { useState, useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Expenses() {
  const { user } = useAuthStore();
  const [expenses, setExpenses] = useState([]);
  const [activeDay, setActiveDay] = useState(null);

  const isSuperAdmin = user?.role === 'superadmin' || user?.is_superuser;

  const [formData, setFormData] = useState({
    description: '',
    category: 'Supplies',
    amount: '',
    payment_method: 'Cash'
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [expRes, daysRes] = await Promise.all([
        api.get('expenses/'),
        api.get('accounting-days/')
      ]);
      setExpenses(expRes.data);
      setActiveDay(daysRes.data.find(d => d.active_status === true) || null);
    } catch (error) {
      toast.error('Failed to load expenses');
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!activeDay) return toast.error('You must open an Accounting Shift first!');

    try {
      await api.post('expenses/', {
        ...formData,
        accounting_day: activeDay.id
      });
      toast.success('Expense recorded');
      setFormData({ description: '', category: 'Supplies', amount: '', payment_method: 'Cash' });
      fetchData();
    } catch (error) {
      toast.error('Error recording expense');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this expense record?')) return;
    try {
      await api.delete(`expenses/${id}/`);
      toast.success('Expense deleted');
      fetchData();
    } catch (error) {
      toast.error('Error deleting expense');
    }
  };

  return (
    <div className="max-w-5xl mx-auto h-full flex flex-col">
      <h1 className="text-2xl font-bold mb-1 text-text-main">Operating Expenses</h1>
      <p className="text-text-muted text-sm mb-6">
        {isSuperAdmin ? 'Log daily expenditures (Rent, Utilities, Restock)' : 'Historical operating expenses (Read-only for Admin)'}
      </p>

      {isSuperAdmin && !activeDay && (
        <div className="bg-red-50 text-red-600 p-4 rounded-xl border border-red-100 mb-6 font-bold">
          ⚠️ There is no active Accounting Day. You must open a shift before you can log expenses.
        </div>
      )}

      {isSuperAdmin && (
        <form onSubmit={handleAdd} className="bg-surface p-6 rounded-2xl shadow-sm border border-border-light mb-8 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">Description</label>
              <input type="text" required value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} placeholder="e.g. Bought more cups" className="w-full bg-bg-main border border-border-light rounded-xl px-4 py-2.5 outline-none focus:border-brand-orange text-text-main" />
            </div>
            <div>
              <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">Amount (Nfk)</label>
              <input type="number" step="0.01" required value={formData.amount} onChange={e => setFormData({ ...formData, amount: e.target.value })} placeholder="0.00" className="w-full bg-bg-main border border-border-light rounded-xl px-4 py-2.5 outline-none focus:border-brand-orange text-text-main" />
            </div>
            <div>
              <label className="text-xs font-bold text-text-muted uppercase tracking-wider mb-1 block">Category</label>
              <select value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })} className="w-full bg-bg-main border border-border-light rounded-xl px-4 py-2.5 outline-none focus:border-brand-orange text-text-main">
                <option>Supplies</option><option>Utilities</option><option>Rent</option><option>Maintenance</option><option>Others</option>
              </select>
            </div>
            <div className="flex items-end">
              <button type="submit" disabled={!activeDay} className="w-full bg-brand-orange text-white px-4 py-2.5 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center justify-center gap-2 disabled:opacity-50 shadow-sm">
                <Plus size={18} /> Record
              </button>
            </div>
          </div>
        </form>
      )}

      {/* List */}
      <div className="bg-surface rounded-2xl shadow-sm border border-border-light overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase tracking-wider">
                <th className="p-4 font-semibold">Date</th>
                <th className="p-4 font-semibold">Description</th>
                <th className="p-4 font-semibold">Category</th>
                <th className="p-4 font-semibold">Amount</th>
                <th className="p-4 font-semibold">Logged By</th>
                {isSuperAdmin && <th className="p-4 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light">
              {expenses.map(exp => (
                <tr key={exp.id} className="hover:bg-gray-50">
                  <td className="p-4 text-text-muted">{new Date(exp.expense_date).toLocaleDateString()}</td>
                  <td className="p-4 font-bold text-text-main">{exp.description}</td>
                  <td className="p-4 text-text-muted">{exp.category}</td>
                  <td className="p-4 font-bold text-brand-orange">${parseFloat(exp.amount).toFixed(2)}</td>
                  <td className="p-4 text-text-muted">{exp.created_by_username || 'Unknown'}</td>
                  {isSuperAdmin && (
                    <td className="p-4 text-right">
                      <button onClick={() => handleDelete(exp.id)} className="text-red-500 p-2 hover:bg-red-50 rounded-lg">
                        <Trash2 size={18} />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {expenses.length === 0 && <div className="p-8 text-center text-text-muted">No expenses recorded yet.</div>}
        </div>
      </div>
    </div>
  );
}