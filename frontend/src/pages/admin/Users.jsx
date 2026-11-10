import { useState, useEffect } from 'react';
import { Plus, Edit2, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';

export default function Users() {
  const [users, setUsers] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({ username: '', role: 'cashier', pin: '', is_active_user: true });
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await api.get('users/');
      setUsers(res.data);
    } catch (error) {
      toast.error('Failed to load users');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formData.pin.length !== 4) return toast.error('PIN must be exactly 4 digits');

    try {
      if (editingId) {
        await api.patch(`users/${editingId}/`, formData);
        toast.success('User updated');
      } else {
        await api.post('users/', formData);
        toast.success('User created');
      }
      setIsModalOpen(false);
      fetchUsers();
    } catch (error) {
      toast.error('Failed to save user (Username might be taken)');
    }
  };

  const openModal = (user = null) => {
    if (user) {
      setEditingId(user.id);
      setFormData({ username: user.username, role: user.role, pin: '', is_active_user: user.is_active_user });
    } else {
      setEditingId(null);
      setFormData({ username: '', role: 'cashier', pin: '', is_active_user: true });
    }
    setIsModalOpen(true);
  };

  return (
    <div className="max-w-5xl mx-auto flex flex-col h-full">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-text-main">System Access</h1>
          <p className="text-text-muted text-sm">Manage POS logins and PIN codes.</p>
        </div>
        <button onClick={() => openModal()} className="bg-brand-orange text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2">
          <Plus size={18} /> Add User
        </button>
      </div>

      <div className="bg-surface rounded-2xl shadow-sm border border-border-light overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase">
              <th className="p-4">Username</th>
              <th className="p-4">Role</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-light">
            {users.map(u => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="p-4 font-bold">{u.username} {u.is_superuser && <ShieldAlert size={14} className="inline text-brand-orange ml-1" title="Superuser" />}</td>
                <td className="p-4 capitalize">{u.role}</td>
                <td className="p-4">
                  <span className={`px-2 py-1 rounded-md text-xs font-bold ${u.is_active_user ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {u.is_active_user ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="p-4 text-right">
                  <button onClick={() => openModal(u)} className="p-2 text-text-muted hover:text-brand-orange bg-gray-100 rounded-lg">
                    <Edit2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-surface p-6 rounded-2xl w-full max-w-sm shadow-xl scale-in-center">
            <h2 className="text-xl font-bold mb-4">{editingId ? 'Edit User' : 'New User'}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted">Username</label>
                <input type="text" required value={formData.username} onChange={e => setFormData({ ...formData, username: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange" />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted">Role</label>
                <select value={formData.role} onChange={e => setFormData({ ...formData, role: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange">
                  <option value="cashier">Cashier</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted">4-Digit PIN {editingId && '(Leave blank to keep current)'}</label>
                <input type="text" pattern="\d{4}" maxLength="4" required={!editingId} value={formData.pin} onChange={e => setFormData({ ...formData, pin: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange tracking-widest font-bold" />
              </div>
              <div className="flex items-center gap-2 pt-2">
                <input type="checkbox" checked={formData.is_active_user} onChange={e => setFormData({ ...formData, is_active_user: e.target.checked })} className="w-4 h-4 accent-brand-orange" />
                <label className="text-sm font-bold">Account is Active</label>
              </div>
              <div className="flex gap-2 pt-4">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-3 bg-gray-100 rounded-xl font-bold hover:bg-gray-200">Cancel</button>
                <button type="submit" className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold hover:bg-brand-orange-hover shadow-md">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}