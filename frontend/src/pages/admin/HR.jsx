import { useState, useEffect } from 'react';
import { Users, Wallet, Plus, Edit2, Trash2, CheckCircle, Ban, History } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import { calculateSalaryDetails } from '../../lib/salaryUtils';

export default function HR() {
  const [employees, setEmployees] = useState([]);
  const [activeTab, setActiveTab] = useState('roster'); // 'roster' or 'payroll'

  // Form states
  const [showEmployeeModal, setShowEmployeeModal] = useState(false);
  const [employeeFormData, setEmployeeFormData] = useState({ name: '', role: '', base_salary: '', join_date: '', pay_day: 30 });
  const [isEditing, setIsEditing] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(null);

  // Adjustment Modal states
  const [showAdjModal, setShowAdjModal] = useState(false);
  const [adjType, setAdjType] = useState('bonus'); // 'bonus' or 'debt'
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDesc, setAdjDesc] = useState('');

  useEffect(() => {
    fetchEmployees();
  }, []);

  const fetchEmployees = async () => {
    try {
      const res = await api.get('employees/');
      setEmployees(res.data);
    } catch (error) {
      toast.error('Failed to load HR data');
    }
  };

  const handleEmployeeSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditing) {
        // Update Employee
        await api.patch(`employees/${selectedEmployeeId}/`, {
          name: employeeFormData.name,
          role: employeeFormData.role
        });
        // Update Salary Config
        const emp = employees.find(e => e.id === selectedEmployeeId);
        if (emp.salary) {
          await api.patch(`salaries/${emp.salary.id}/`, {
            base_salary: employeeFormData.base_salary,
            join_date: employeeFormData.join_date,
            pay_day: employeeFormData.pay_day
          });
        }
        toast.success('Employee updated');
      } else {
        // Create Employee
        const empRes = await api.post('employees/', {
          name: employeeFormData.name,
          role: employeeFormData.role,
          active: true
        });
        // Create Salary Config
        await api.post('salaries/', {
          employee: empRes.data.id,
          base_salary: employeeFormData.base_salary,
          join_date: employeeFormData.join_date,
          pay_day: employeeFormData.pay_day
        });
        toast.success('Employee onboarded successfully');
      }
      setShowEmployeeModal(false);
      fetchEmployees();
    } catch (error) {
      toast.error('Failed to save employee data');
    }
  };

  const openEditModal = (emp) => {
    setIsEditing(true);
    setSelectedEmployeeId(emp.id);
    setEmployeeFormData({
      name: emp.name,
      role: emp.role,
      base_salary: emp.salary?.base_salary || '',
      join_date: emp.salary?.join_date || '',
      pay_day: emp.salary?.pay_day || 30
    });
    setShowEmployeeModal(true);
  };

  const handleAdjustmentSubmit = async (e) => {
    e.preventDefault();
    const emp = employees.find(e => e.id === selectedEmployeeId);
    try {
      await api.post(`salaries/${emp.salary.id}/adjust/`, {
        type: adjType,
        amount: adjAmount,
        description: adjDesc
      });
      toast.success(`${adjType} recorded successfully`);
      setShowAdjModal(false);
      fetchEmployees();
    } catch (error) {
      toast.error('Failed to record adjustment');
    }
  };

  const handleFinalize = async (emp) => {
    if (window.confirm(`Are you sure you want to finalize payment for ${emp.name}? This will reset their debt and bonus to zero.`)) {
      try {
        await api.post(`salaries/${emp.salary.id}/finalize/`);
        toast.success(`Payment finalized for ${emp.name}`);
        fetchEmployees();
      } catch (error) {
        toast.error('Failed to finalize payment');
      }
    }
  };

  const handleToggleActive = async (emp) => {
    if (window.confirm(`Toggle active status for ${emp.name}?`)) {
      try {
        await api.patch(`employees/${emp.id}/`, { active: !emp.active });
        toast.success('Employee status updated');
        fetchEmployees();
      } catch (error) {
        toast.error('Failed to update status');
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main">Human Resources</h1>
          <p className="text-text-muted text-sm">Manage team members and process payroll</p>
        </div>

        <div className="flex bg-surface p-1 rounded-xl border border-border-light shadow-sm w-full md:w-auto">
          <button
            onClick={() => setActiveTab('roster')}
            className={`flex-1 md:w-32 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'roster' ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'}`}
          >
            <Users size={16} /> Roster
          </button>
          <button
            onClick={() => setActiveTab('payroll')}
            className={`flex-1 md:w-32 py-2 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'payroll' ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'}`}
          >
            <Wallet size={16} /> Payroll
          </button>
        </div>
      </div>

      {/* Roster Tab */}
      {activeTab === 'roster' && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="p-4 border-b border-border-light flex justify-end bg-gray-50 shrink-0">
            <button
              onClick={() => { setIsEditing(false); setEmployeeFormData({ name: '', role: '', base_salary: '', join_date: '', pay_day: 30 }); setShowEmployeeModal(true); }}
              className="flex items-center gap-2 bg-brand-orange text-white px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-brand-orange-hover transition-colors shadow-sm"
            >
              <Plus size={18} /> Onboard Employee
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase tracking-wider">
                  <th className="p-4 font-semibold">Name</th>
                  <th className="p-4 font-semibold">Role</th>
                  <th className="p-4 font-semibold">Base Salary (Nfk)</th>
                  <th className="p-4 font-semibold">Status</th>
                  <th className="p-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {employees.map(emp => (
                  <tr key={emp.id} className="hover:bg-gray-50">
                    <td className="p-4 font-bold text-text-main">{emp.name}</td>
                    <td className="p-4 text-text-muted">{emp.role}</td>
                    <td className="p-4 font-bold">{parseFloat(emp.salary?.base_salary || 0).toFixed(2)}</td>
                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${emp.active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {emp.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => openEditModal(emp)} className="p-2 text-text-muted hover:text-brand-orange bg-surface border border-border-light rounded-lg shadow-sm">
                          <Edit2 size={16} />
                        </button>
                        <button onClick={() => handleToggleActive(emp)} className={`p-2 rounded-lg shadow-sm border ${emp.active ? 'text-red-500 hover:bg-red-50 border-red-100' : 'text-green-500 hover:bg-green-50 border-green-100'}`}>
                          {emp.active ? <Ban size={16} /> : <CheckCircle size={16} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payroll Tab */}
      {activeTab === 'payroll' && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="p-4 border-b border-border-light bg-gray-50 flex justify-between items-center shrink-0">
            <h3 className="font-bold text-text-main">Current Period: {new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}</h3>
            <button className="flex items-center gap-2 text-text-muted hover:text-text-main font-bold text-sm bg-surface border border-border-light px-4 py-2 rounded-xl shadow-sm">
              <History size={16} /> View History
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase tracking-wider">
                  <th className="p-4 font-semibold">Employee</th>
                  <th className="p-4 font-semibold">Days Worked</th>
                  <th className="p-4 font-semibold">Pro-Rated Salary</th>
                  <th className="p-4 font-semibold text-red-500">Debt (-)</th>
                  <th className="p-4 font-semibold text-green-500">Bonus (+)</th>
                  <th className="p-4 font-semibold">NET DUE</th>
                  <th className="p-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {employees.filter(e => e.active).map(emp => {
                  const salaryData = emp.salary || {};
                  const { workingDays, proRatedSalary } = calculateSalaryDetails(
                    salaryData.base_salary,
                    salaryData.join_date,
                    salaryData.pay_day || 30
                  );
                  const debt = parseFloat(salaryData.current_debt || 0);
                  const bonus = parseFloat(salaryData.current_bonus || 0);
                  const netDue = proRatedSalary - debt + bonus;

                  return (
                    <tr key={emp.id} className="hover:bg-gray-50">
                      <td className="p-4 font-bold text-text-main">{emp.name}</td>
                      <td className="p-4 text-text-muted">{workingDays} Days</td>
                      <td className="p-4 text-text-muted">{proRatedSalary.toFixed(2)}</td>
                      <td className="p-4 font-bold text-red-500">{debt.toFixed(2)}</td>
                      <td className="p-4 font-bold text-green-500">{bonus.toFixed(2)}</td>
                      <td className={`p-4 font-extrabold text-lg ${netDue < 0 ? 'text-red-500' : 'text-text-main'}`}>
                        {netDue.toFixed(2)}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => { setSelectedEmployeeId(emp.id); setAdjType('debt'); setAdjAmount(''); setAdjDesc(''); setShowAdjModal(true); }}
                            className="px-3 py-1.5 bg-red-50 text-red-600 border border-red-100 rounded-lg text-xs font-bold hover:bg-red-100 transition-colors"
                          >
                            - Debt
                          </button>
                          <button
                            onClick={() => { setSelectedEmployeeId(emp.id); setAdjType('bonus'); setAdjAmount(''); setAdjDesc(''); setShowAdjModal(true); }}
                            className="px-3 py-1.5 bg-green-50 text-green-600 border border-green-100 rounded-lg text-xs font-bold hover:bg-green-100 transition-colors"
                          >
                            + Bonus
                          </button>
                          <button
                            onClick={() => handleFinalize(emp)}
                            className="px-4 py-1.5 bg-text-main text-white rounded-lg text-xs font-bold hover:bg-black transition-colors shadow-sm ml-2"
                          >
                            Finalize
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Employee Modal */}
      {showEmployeeModal && (
        <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 rounded-2xl w-full max-w-md shadow-2xl border border-border-light scale-in-center">
            <h2 className="text-xl font-bold mb-4">{isEditing ? 'Edit Employee' : 'Onboard Employee'}</h2>
            <form onSubmit={handleEmployeeSubmit} className="space-y-4">
              <div>
                <label className="text-sm font-bold text-text-muted mb-1 block">Full Name</label>
                <input type="text" required value={employeeFormData.name} onChange={e => setEmployeeFormData({ ...employeeFormData, name: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange" />
              </div>
              <div>
                <label className="text-sm font-bold text-text-muted mb-1 block">Role</label>
                <select required value={employeeFormData.role} onChange={e => setEmployeeFormData({ ...employeeFormData, role: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange">
                  <option value="">Select Role</option>
                  <option value="Bartender">Bartender</option>
                  <option value="Server">Server</option>
                  <option value="Manager">Manager</option>
                  <option value="Guard">Guard</option>
                  <option value="Janitor">Janitor</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-bold text-text-muted mb-1 block">Monthly Salary</label>
                  <input type="number" step="0.01" required value={employeeFormData.base_salary} onChange={e => setEmployeeFormData({ ...employeeFormData, base_salary: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange" />
                </div>
                <div>
                  <label className="text-sm font-bold text-text-muted mb-1 block">Pay Day (1-31)</label>
                  <input type="number" required min="1" max="31" value={employeeFormData.pay_day} onChange={e => setEmployeeFormData({ ...employeeFormData, pay_day: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange" />
                </div>
              </div>
              <div>
                <label className="text-sm font-bold text-text-muted mb-1 block">Join Date (For Pro-Rating)</label>
                <input type="date" required value={employeeFormData.join_date} onChange={e => setEmployeeFormData({ ...employeeFormData, join_date: e.target.value })} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange" />
              </div>
              <div className="flex gap-3 pt-4">
                <button type="button" onClick={() => setShowEmployeeModal(false)} className="flex-1 py-3 font-bold text-text-muted hover:bg-gray-100 rounded-xl transition-colors">Cancel</button>
                <button type="submit" className="flex-[2] bg-brand-orange text-white font-bold py-3 rounded-xl hover:bg-brand-orange-hover transition-colors shadow-md">Save Employee</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Adjustment Modal (Debt/Bonus) */}
      {showAdjModal && (
        <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 rounded-2xl w-full max-w-sm shadow-2xl border border-border-light scale-in-center">
            <h2 className="text-xl font-bold mb-1">Record {adjType === 'debt' ? 'Debt' : 'Bonus'}</h2>
            <p className="text-text-muted text-sm mb-4">For {employees.find(e => e.id === selectedEmployeeId)?.name}</p>

            <form onSubmit={handleAdjustmentSubmit} className="space-y-4">
              <div>
                <label className="text-sm font-bold text-text-muted mb-1 block">Amount (Nfk)</label>
                <input type="number" step="0.01" autoFocus required value={adjAmount} onChange={e => setAdjAmount(e.target.value)} className={`w-full p-4 bg-bg-main border-2 rounded-xl outline-none text-lg font-bold ${adjType === 'debt' ? 'focus:border-red-400' : 'focus:border-green-400'}`} placeholder="0.00" />
              </div>
              <div>
                <label className="text-sm font-bold text-text-muted mb-1 block">Description (Optional)</label>
                <input type="text" value={adjDesc} onChange={e => setAdjDesc(e.target.value)} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-gray-400" placeholder="e.g. Broken glass, Great service" />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowAdjModal(false)} className="flex-1 py-3 font-bold text-text-muted hover:bg-gray-100 rounded-xl transition-colors">Cancel</button>
                <button type="submit" className={`flex-[2] text-white font-bold py-3 rounded-xl transition-colors shadow-md ${adjType === 'debt' ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600'}`}>
                  Confirm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}