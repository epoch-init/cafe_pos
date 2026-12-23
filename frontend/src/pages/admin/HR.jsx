import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Users as UsersIcon, Wallet, Plus, Edit2, CheckCircle, Ban, Key } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';
import { calculateSalaryDetails } from '../../lib/salaryUtils';

export default function HR() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const [users, setUsers] = useState([]);
  const [activeTab, setActiveTab] = useState('roster');
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  // Super-Admins, Admins, and Cashiers have full CRUD access over staff
  const canManageStaff = ['superadmin', 'admin', 'cashier'].includes(user?.role) || user?.is_superuser;

  const [formData, setFormData] = useState({
    username: '', role: 'waitstaff', base_salary: '', join_date: '', pay_day: 30
  });

  const [showAdjModal, setShowAdjModal] = useState(false);
  const [adjType, setAdjType] = useState('bonus');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDesc, setAdjDesc] = useState('');

  useEffect(() => {
    fetchUsers();
  }, []);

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
        await api.patch(`hr-users/${selectedId}/`, {
          username: formData.username,
          role: formData.role
        });

        const emp = users.find(u => u.id === selectedId);
        if (emp.salary) {
          await api.patch(`salaries/${emp.salary.id}/`, {
            base_salary: formData.base_salary,
            join_date: formData.join_date,
            pay_day: formData.pay_day
          });
        }
        toast.success('Staff member updated successfully');
      } else {
        const res = await api.post('hr-users/', {
          username: formData.username,
          role: formData.role,
          is_active_user: true
        });

        await api.post('salaries/', {
          user: res.data.id,
          base_salary: formData.base_salary,
          join_date: formData.join_date,
          pay_day: formData.pay_day
        });

        toast.success(`Staff onboarded! Default PIN is 1234.`);
      }
      setShowModal(false);
      fetchUsers();
    } catch (error) {
      toast.error('Failed to save data. Username might already exist.');
    }
  };

  const openEditModal = (u) => {
    setIsEditing(true);
    setSelectedId(u.id);
    setFormData({
      username: u.username,
      role: u.role,
      base_salary: u.salary?.base_salary || '',
      join_date: u.salary?.join_date || '',
      pay_day: u.salary?.pay_day || 30
    });
    setShowModal(true);
  };

  const handleToggleActive = async (u) => {
    if (window.confirm(`${u.is_active_user ? 'Disable' : 'Enable'} login for ${u.username}?`)) {
      try {
        await api.patch(`hr-users/${u.id}/`, { is_active_user: !u.is_active_user });
        toast.success(`Login access ${u.is_active_user ? 'disabled' : 'enabled'}`);
        fetchUsers();
      } catch (error) {
        toast.error('Failed to update status');
      }
    }
  };

  const handleAdjustmentSubmit = async (e) => {
    e.preventDefault();
    const emp = users.find(u => u.id === selectedId);
    try {
      await api.post(`salaries/${emp.salary.id}/adjust/`, {
        type: adjType,
        amount: adjAmount,
        description: adjDesc
      });
      toast.success(`${adjType} recorded successfully`);
      setShowAdjModal(false);
      fetchUsers();
    } catch (error) {
      toast.error('Error recording adjustment');
    }
  };

  const handleFinalize = async (emp) => {
    if (window.confirm(`Finalize payment for ${emp.username} and reset debt/bonus to zero?`)) {
      try {
        await api.post(`salaries/${emp.salary.id}/finalize/`);
        toast.success('Payment finalized');
        fetchUsers();
      } catch (error) {
        toast.error('Failed to finalize payment');
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full">

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main">{t('team_payroll')}</h1>
          <p className="text-text-muted text-sm">{t('team_payroll_desc')}</p>
        </div>
        <div className="flex bg-surface p-1 rounded-xl border border-border-light shadow-sm w-full md:w-auto">
          <button onClick={() => setActiveTab('roster')} className={`flex-1 md:w-32 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'roster' ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'}`}>
            <UsersIcon size={16} /> {t('roster')}
          </button>
          <button onClick={() => setActiveTab('payroll')} className={`flex-1 md:w-32 py-2 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'payroll' ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'}`}>
            <Wallet size={16} /> {t('payroll')}
          </button>
        </div>
      </div>

      {activeTab === 'roster' && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          {canManageStaff && (
            <div className="p-4 border-b border-border-light flex justify-end bg-gray-50 dark:bg-stone-800 shrink-0">
              <button
                onClick={() => {
                  setIsEditing(false);
                  setFormData({ username: '', role: 'waitstaff', base_salary: '', join_date: '', pay_day: 30 });
                  setShowModal(true);
                }}
                className="flex items-center gap-2 bg-brand-orange text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm hover:bg-brand-orange-hover shadow-sm active:scale-95 transition-all"
              >
                <Plus size={18} /> {t('onboard_staff')}
              </button>
            </div>
          )}
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase tracking-wider">
                  <th className="p-4 font-semibold">{t('username')}</th>
                  <th className="p-4 font-semibold">{t('role')}</th>
                  <th className="p-4 font-semibold">{t('base_salary')}</th>
                  <th className="p-4 font-semibold">{t('login_status')}</th>
                  {canManageStaff && <th className="p-4 font-semibold text-right">{t('actions')}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light text-sm">
                {users.map(u => (
                  <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-stone-800/50 transition-colors">
                    <td className="p-4 font-bold text-text-main">@{u.username}</td>
                    <td className="p-4 capitalize text-text-muted text-xs">{u.role}</td>
                    <td className="p-4 font-bold text-text-main font-mono">{parseFloat(u.salary?.base_salary || 0).toFixed(2)} Nfk</td>
                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${u.is_active_user ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'}`}>
                        {u.is_active_user ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    {canManageStaff && (
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-2">
                          <button onClick={() => openEditModal(u)} className="p-2 text-text-muted hover:text-brand-orange bg-surface border border-border-light rounded-lg shadow-sm transition-colors">
                            <Edit2 size={16} />
                          </button>
                          <button onClick={() => handleToggleActive(u)} className={`p-2 rounded-lg shadow-sm border transition-colors ${u.is_active_user ? 'text-red-500 border-red-100 hover:bg-red-50' : 'text-green-500 border-green-100 hover:bg-green-50'}`}>
                            {u.is_active_user ? <Ban size={16} /> : <CheckCircle size={16} />}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'payroll' && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="overflow-x-auto flex-1 p-4">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase tracking-wider">
                  <th className="p-4 font-semibold">{t('username')}</th>
                  <th className="p-4 font-semibold">{t('worked')}</th>
                  <th className="p-4 font-semibold">{t('pro_rated')}</th>
                  <th className="p-4 font-semibold text-red-500">{t('debt')}</th>
                  <th className="p-4 font-semibold text-green-500">{t('bonus')}</th>
                  <th className="p-4 font-semibold">{t('net_due')}</th>
                  {canManageStaff && <th className="p-4 font-semibold text-right">{t('actions')}</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light text-sm">
                {users.filter(u => u.is_active_user).map(u => {
                  const s = u.salary || {};
                  const { workingDays, proRatedSalary } = calculateSalaryDetails(s.base_salary, s.join_date, s.pay_day || 30);
                  const debt = parseFloat(s.current_debt || 0);
                  const bonus = parseFloat(s.current_bonus || 0);
                  const netDue = proRatedSalary - debt + bonus;

                  return (
                    <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-stone-800/50 transition-colors">
                      <td className="p-4 font-bold text-text-main">@{u.username}</td>
                      <td className="p-4 text-text-muted font-mono">{workingDays} Days</td>
                      <td className="p-4 text-text-muted font-mono">{proRatedSalary.toFixed(2)}</td>
                      <td className="p-4 font-bold text-red-500 font-mono">{debt.toFixed(2)}</td>
                      <td className="p-4 font-bold text-green-500 font-mono">{bonus.toFixed(2)}</td>
                      <td className={`p-4 font-extrabold text-base font-mono ${netDue < 0 ? 'text-red-500' : 'text-text-main'}`}>
                        {netDue.toFixed(2)} Nfk
                      </td>
                      {canManageStaff && (
                        <td className="p-4">
                          <div className="flex items-center justify-end gap-2">
                            <button onClick={() => { setSelectedId(u.id); setAdjType('debt'); setAdjAmount(''); setAdjDesc(''); setShowAdjModal(true); }} className="px-3 py-1.5 bg-red-50 text-red-600 border border-red-100 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors">
                              - {t('debt')}
                            </button>
                            <button onClick={() => { setSelectedId(u.id); setAdjType('bonus'); setAdjAmount(''); setAdjDesc(''); setShowAdjModal(true); }} className="px-3 py-1.5 bg-green-50 text-green-600 border border-green-100 rounded-lg text-xs font-bold hover:bg-green-100 transition-colors">
                              + {t('bonus')}
                            </button>
                            <button onClick={() => handleFinalize(u)} className="px-4 py-1.5 bg-text-main text-surface rounded-lg text-xs font-bold hover:opacity-90 transition-colors shadow-sm ml-2">
                              {t('finalize')}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {canManageStaff && showModal && (
        <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-md shadow-2xl border border-border-light scale-in-center">
            <h2 className="text-xl font-bold text-text-main mb-4">{isEditing ? 'Edit Staff' : t('onboard_staff')}</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted mb-1 block uppercase tracking-wider">{t('username')}</label>
                <input required value={formData.username} onChange={e => setFormData({ ...formData, username: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main text-xs sm:text-sm font-bold shadow-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted mb-1 block uppercase tracking-wider">{t('role')}</label>
                <select required value={formData.role} onChange={e => setFormData({ ...formData, role: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main text-xs sm:text-sm shadow-sm">
                  <option value="waitstaff">Waitstaff</option>
                  <option value="cashier">Cashier</option>
                  <option value="manager">Manager</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-text-muted mb-1 block uppercase tracking-wider">{t('base_salary')}</label>
                  <input type="number" step="0.01" required value={formData.base_salary} onChange={e => setFormData({ ...formData, base_salary: e.target.value })} className="w-full p-3 bg-bg-main rounded-xl border border-border-light outline-none focus:border-brand-orange text-text-main font-mono text-xs sm:text-sm shadow-sm" />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-muted mb-1 block uppercase tracking-wider">{t('date')}</label>
                  <input type="date" required value={formData.join_date} onChange={e => setFormData({ ...formData, join_date: e.target.value })} className="w-full p-3 bg-bg-main rounded-xl border border-border-light outline-none focus:border-brand-orange text-text-main text-xs sm:text-sm shadow-sm" />
                </div>
              </div>

              {!isEditing && (
                <div className="bg-brand-orange-light/50 p-3 rounded-xl border border-brand-orange/20 flex gap-2 items-start mt-2">
                  <Key size={16} className="text-brand-orange shrink-0 mt-0.5" />
                  <p className="text-xs text-brand-orange font-semibold">
                    Default PIN is set to <strong>1234</strong>. Staff can change it in the Settings menu.
                  </p>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold hover:bg-gray-200 transition-colors text-xs">{t('cancel')}</button>
                <button type="submit" className="flex-[2] bg-brand-orange text-white rounded-xl font-bold hover:bg-brand-orange-hover transition-colors shadow-md active:scale-95 text-xs">
                  {isEditing ? t('save') : t('onboard_staff')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {canManageStaff && showAdjModal && (
        <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface p-6 sm:p-8 rounded-3xl w-full max-w-sm shadow-2xl border border-border-light scale-in-center">
            <h2 className="text-xl font-bold text-text-main mb-1">Record {adjType === 'debt' ? t('debt') : t('bonus')}</h2>
            <p className="text-text-muted text-xs mb-6">For @{users.find(u => u.id === selectedId)?.username}</p>

            <form onSubmit={handleAdjustmentSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted mb-1 block uppercase tracking-wider">{t('amount_nfk')}</label>
                <input
                  type="number" step="0.01" autoFocus required
                  value={adjAmount} onChange={e => setAdjAmount(e.target.value)}
                  placeholder="0.00"
                  className={`w-full p-4 bg-bg-main border-2 rounded-xl outline-none text-xl font-bold shadow-sm transition-colors ${adjType === 'debt' ? 'focus:border-red-400 text-red-600' : 'focus:border-green-400 text-green-600'}`}
                />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted mb-1 block uppercase tracking-wider">{t('description')}</label>
                <input
                  type="text"
                  value={adjDesc} onChange={e => setAdjDesc(e.target.value)}
                  placeholder="Optional description"
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main text-xs sm:text-sm shadow-sm"
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setShowAdjModal(false)} className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold hover:bg-gray-200 transition-colors text-xs">{t('cancel')}</button>
                <button type="submit" className={`flex-[2] text-white font-bold py-3 rounded-xl transition-colors shadow-md active:scale-95 text-xs ${adjType === 'debt' ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600'}`}>
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}