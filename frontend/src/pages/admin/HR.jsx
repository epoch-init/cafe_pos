import { useState, useEffect } from 'react';
import { Users as UsersIcon, Wallet, Plus, Edit2, CheckCircle, Ban, Key } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import { calculateSalaryDetails } from '../../lib/salaryUtils';

export default function HR() {
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState('roster');
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const [formData, setFormData] = useState({
    username: '', role: 'cashier', base_salary: '', join_date: '', pay_day: 30
  });

  const [showAdjModal, setShowAdjModal] = useState(false);
  const [adjType, setAdjType] = useState('bonus');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDesc, setAdjDesc] = useState('');

  useEffect(() => { fetchUsers(); }, []);

  const fetchUsers = async () => {
    try {
      const res = await api.get('hr-users/');
      setUsers(res.data);
    } catch (error) {
      toast.error('Failed to load HR data');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        await api.patch(`hr-users/${selectedId}/`, { username: formData.username, role: formData.role });
        const emp = users.find(u => u.id === selectedId);
        if (emp.salary) {
          await api.patch(`salaries/${emp.salary.id}/`, { base_salary: formData.base_salary, join_date: formData.join_date, pay_day: formData.pay_day });
        }
        toast.success('Updated successfully');
      } else {
        const res = await api.post('hr-users/', { username: formData.username, role: formData.role, is_active_user: true });
        await api.post('salaries/', { user: res.data.id, base_salary: formData.base_salary, join_date: formData.join_date, pay_day: formData.pay_day });
        toast.success(`User onboarded! Default PIN is 1234.`);
      }
      setShowModal(false);
      fetchUsers();
    } catch (error) {
      toast.error('Failed to save data. Username might exist.');
    }
  };

  const openEditModal = (u) => {
    setIsEditing(true); setSelectedId(u.id);
    setFormData({ username: u.username, role: u.role, base_salary: u.salary?.base_salary || '', join_date: u.salary?.join_date || '', pay_day: u.salary?.pay_day || 30 });
    setShowModal(true);
  };

  const handleToggleActive = async (u) => {
    if (window.confirm(`${u.is_active_user ? 'Disable' : 'Enable'} login for ${u.username}?`)) {
      await api.patch(`hr-users/${u.id}/`, { is_active_user: !u.is_active_user });
      fetchUsers();
    }
  };

  const handleAdjustmentSubmit = async (e) => {
    e.preventDefault();
    const emp = users.find(u => u.id === selectedId);
    try {
      await api.post(`salaries/${emp.salary.id}/adjust/`, { type: adjType, amount: adjAmount, description: adjDesc });
      toast.success('Recorded');
      setShowAdjModal(false);
      fetchUsers();
    } catch (error) { toast.error('Error'); }
  };

  const handleFinalize = async (emp) => {
    if (window.confirm('Finalize payment and reset debt/bonus to zero?')) {
      await api.post(`salaries/${emp.salary.id}/finalize/`);
      toast.success('Finalized');
      fetchUsers();
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main">Team & Payroll</h1>
          <p className="text-text-muted text-sm">Manage staff logins, roles, and salaries</p>
        </div>
        <div className="flex bg-surface p-1 rounded-xl border border-border-light shadow-sm w-full md:w-auto">
          <button onClick={() => setActiveTab('roster')} className={`flex-1 md:w-32 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'roster' ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'}`}><UsersIcon size={16} /> Roster</button>
          <button onClick={() => setActiveTab('payroll')} className={`flex-1 md:w-32 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'payroll' ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'}`}><Wallet size={16} /> Payroll</button>
        </div>
      </div>

      {activeTab === 'roster' && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="p-4 border-b border-border-light flex justify-end bg-gray-50">
            <button onClick={() => { setIsEditing(false); setFormData({ username: '', role: 'cashier', base_salary: '', join_date: '', pay_day: 30 }); setShowModal(true); }} className="flex items-center gap-2 bg-brand-orange text-white px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-brand-orange-hover shadow-sm"><Plus size={18} /> Onboard Staff</button>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase">
                <th className="p-4">Username</th><th className="p-4">Role</th><th className="p-4">Base Salary</th><th className="p-4">Login Status</th><th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light">
              {users.map(u => (
                <tr key={u.id} className="hover:bg-gray-50">
                  <td className="p-4 font-bold">{u.username}</td>
                  <td className="p-4 capitalize">{u.role}</td>
                  <td className="p-4">{parseFloat(u.salary?.base_salary || 0).toFixed(2)} Nfk</td>
                  <td className="p-4"><span className={`px-3 py-1 rounded-full text-xs font-bold ${u.is_active_user ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>{u.is_active_user ? 'Active' : 'Disabled'}</span></td>
                  <td className="p-4 flex justify-end gap-2">
                    <button onClick={() => openEditModal(u)} className="p-2 text-text-muted hover:text-brand-orange bg-surface border border-border-light rounded-lg"><Edit2 size={16} /></button>
                    <button onClick={() => handleToggleActive(u)} className={`p-2 rounded-lg border ${u.is_active_user ? 'text-red-500 border-red-100 hover:bg-red-50' : 'text-green-500 border-green-100 hover:bg-green-50'}`}>{u.is_active_user ? <Ban size={16} /> : <CheckCircle size={16} />}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'payroll' && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="overflow-x-auto flex-1 p-4">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase">
                  <th className="p-4">Staff</th><th className="p-4">Worked</th><th className="p-4">Pro-Rated</th><th className="p-4 text-red-500">Debt</th><th className="p-4 text-green-500">Bonus</th><th className="p-4">Net Due</th><th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {users.filter(u => u.is_active_user).map(u => {
                  const s = u.salary || {};
                  const { workingDays, proRatedSalary } = calculateSalaryDetails(s.base_salary, s.join_date, s.pay_day || 30);
                  const debt = parseFloat(s.current_debt || 0);
                  const bonus = parseFloat(s.current_bonus || 0);
                  const netDue = proRatedSalary - debt + bonus;

                  return (
                    <tr key={u.id} className="hover:bg-gray-50">
                      <td className="p-4 font-bold">{u.username}</td>
                      <td className="p-4">{workingDays} Days</td>
                      <td className="p-4">{proRatedSalary.toFixed(2)}</td>
                      <td className="p-4 text-red-500 font-bold">{debt.toFixed(2)}</td>
                      <td className="p-4 text-green-500 font-bold">{bonus.toFixed(2)}</td>
                      <td className="p-4 font-extrabold text-lg">{netDue.toFixed(2)}</td>
                      <td className="p-4 flex justify-end gap-2">
                        <button onClick={() => { setSelectedId(u.id); setAdjType('debt'); setShowAdjModal(true); }} className="px-3 py-1 bg-red-50 text-red-600 rounded-lg text-xs font-bold">- Debt</button>
                        <button onClick={() => { setSelectedId(u.id); setAdjType('bonus'); setShowAdjModal(true); }} className="px-3 py-1 bg-green-50 text-green-600 rounded-lg text-xs font-bold">+ Bonus</button>
                        <button onClick={() => handleFinalize(u)} className="px-3 py-1 bg-text-main text-white rounded-lg text-xs font-bold">Finalize</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Onboard Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-text-main/40 z-50 flex items-center justify-center p-4">
          <div className="bg-surface p-6 rounded-2xl w-full max-w-md shadow-2xl scale-in-center">
            <h2 className="text-xl font-bold mb-4">{isEditing ? 'Edit Staff' : 'Onboard Staff'}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div><label className="text-xs font-bold text-text-muted">Username (Login Name)</label><input required value={formData.username} onChange={e => setFormData({ ...formData, username: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange" /></div>
              <div>
                <label className="text-xs font-bold text-text-muted">Role</label>
                <select required value={formData.role} onChange={e => setFormData({ ...formData, role: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange">
                  <option value="cashier">Cashier</option><option value="admin">Admin</option><option value="bartender">Bartender</option><option value="server">Server</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="text-xs font-bold text-text-muted">Monthly Salary</label><input type="number" step="0.01" required value={formData.base_salary} onChange={e => setFormData({ ...formData, base_salary: e.target.value })} className="w-full p-3 bg-bg-main rounded-xl border border-border-light outline-none" /></div>
                <div><label className="text-xs font-bold text-text-muted">Join Date</label><input type="date" required value={formData.join_date} onChange={e => setFormData({ ...formData, join_date: e.target.value })} className="w-full p-3 bg-bg-main rounded-xl border border-border-light outline-none" /></div>
              </div>
              {!isEditing && <p className="text-xs text-brand-orange font-bold flex items-center gap-1"><Key size={14} /> Default PIN is set to 1234. They can change it in Settings.</p>}
              <div className="flex gap-2 pt-4">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-3 bg-gray-100 rounded-xl font-bold">Cancel</button>
                <button type="submit" className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjust Modal */}
      {showAdjModal && (
        <div className="fixed inset-0 bg-text-main/40 z-50 flex items-center justify-center p-4">
          <div className="bg-surface p-6 rounded-2xl w-full max-w-sm shadow-2xl scale-in-center">
            <h2 className="text-xl font-bold mb-4">Record {adjType}</h2>
            <form onSubmit={handleAdjustmentSubmit} className="space-y-4">
              <input type="number" step="0.01" autoFocus required value={adjAmount} onChange={e => setAdjAmount(e.target.value)} placeholder="Amount" className="w-full p-4 bg-bg-main border-2 rounded-xl outline-none text-lg font-bold" />
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowAdjModal(false)} className="flex-1 py-3 bg-gray-100 rounded-xl font-bold">Cancel</button>
                <button type="submit" className="flex-[2] text-white font-bold py-3 rounded-xl bg-brand-orange">Confirm</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}