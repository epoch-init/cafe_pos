import { useState, useEffect } from 'react';
import { CalendarDays, PlayCircle, StopCircle, Clock, Plus, Trash2, X, Sparkles, ShieldCheck, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Accounting() {
  const { user } = useAuthStore();
  const [days, setDays] = useState([]);
  const [activeDay, setActiveDay] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [inGracePeriod, setInGracePeriod] = useState(false);
  const [isAutomated, setIsAutomated] = useState(false);
  const [loading, setLoading] = useState(false);

  // Modal State for adding Automatic Shift Schedule
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [scheduleName, setScheduleName] = useState('');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('16:00');

  const isSuperOrAdmin = user?.role === 'superadmin' || user?.role === 'admin' || user?.is_superuser;

  useEffect(() => {
    fetchInitialData();

    // Zero-overhead 60-second heartbeat to evaluate automated shift boundaries & grace periods
    const interval = setInterval(async () => {
      try {
        const res = await api.post('accounting-days/check_shift/');
        if (res.data.active_shift) {
          setActiveDay(res.data.active_shift);
          setInGracePeriod(res.data.in_grace_period);
        }
      } catch (e) { }
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  const fetchInitialData = async () => {
    try {
      const [daysRes, schedRes, currentRes] = await Promise.all([
        api.get('accounting-days/'),
        api.get('shift-schedules/'),
        api.get('accounting-days/current_shift/')
      ]);
      setDays(daysRes.data);
      setSchedules(schedRes.data);
      if (currentRes.data.active_shift) {
        setActiveDay(currentRes.data.active_shift);
        setInGracePeriod(currentRes.data.in_grace_period);
        setIsAutomated(currentRes.data.is_automated);
      }
    } catch (error) {
      toast.error('Failed to load shift and accounting data');
    }
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleName.trim()) return toast.error('Shift name is required.');

    setLoading(true);
    try {
      await api.post('shift-schedules/', {
        name: scheduleName.trim(),
        start_time: startTime,
        end_time: endTime,
        is_active: true
      });
      toast.success(`Automatic Shift "${scheduleName}" created!`);
      setIsModalOpen(false);
      setScheduleName('');
      fetchInitialData();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to create shift schedule.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSchedule = async (id, name) => {
    if (!window.confirm(`Delete automatic schedule "${name}"?`)) return;
    try {
      await api.delete(`shift-schedules/${id}/`);
      toast.success('Automatic shift removed');
      fetchInitialData();
    } catch (error) {
      toast.error('Failed to delete schedule.');
    }
  };

  const handleStartManualShift = async () => {
    setLoading(true);
    try {
      await api.post('accounting-days/', { name: 'Manual Shift', shift_type: 'manual', active_status: true });
      toast.success('New shift opened successfully!');
      fetchInitialData();
    } catch (error) {
      toast.error('Failed to open shift');
    } finally {
      setLoading(false);
    }
  };

  const handleCloseShift = async () => {
    if (!window.confirm('Are you sure you want to close the current shift?')) return;
    setLoading(true);
    try {
      const res = await api.post('accounting-days/close_active_day/');
      toast.success(`Shift closed! Active: ${res.data.new_shift_name}`);
      fetchInitialData();
    } catch (error) {
      toast.error('Failed to close shift');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto h-full flex flex-col space-y-6">

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main flex items-center gap-2">
            Shifts & Accounting Days
          </h1>
          <p className="text-text-muted text-sm">Automated shift schedule engine with 30-minute handover grace period</p>
        </div>

        {isSuperOrAdmin && (
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all"
          >
            <Plus size={18} /> Add Automatic Shift
          </button>
        )}
      </div>

      {/* Active Shift Card */}
      <div className="bg-surface rounded-3xl p-6 md:p-8 shadow-sm border border-border-light flex flex-col md:flex-row items-center justify-between gap-6 shrink-0 relative overflow-hidden">

        {inGracePeriod && (
          <div className="absolute top-0 inset-x-0 bg-amber-500 text-white text-[11px] font-bold text-center py-1 font-mono tracking-widest uppercase">
            ⚠️ 30-Minute Handover Grace Period Active (Drawer Reconcile)
          </div>
        )}

        <div className="flex items-center gap-5 w-full md:w-auto mt-2 sm:mt-0">
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0 ${activeDay ? 'bg-emerald-500' : 'bg-stone-500'}`}>
            <CalendarDays size={32} />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <h2 className="text-xl font-bold text-text-main">
                {activeDay ? `${activeDay.name} #${activeDay.id}` : 'No Active Shift'}
              </h2>
              {activeDay && (
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider ${activeDay.shift_type === 'automatic'
                  ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                  : activeDay.shift_type === 'default'
                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  }`}>
                  {activeDay.shift_type}
                </span>
              )}
            </div>

            <p className="text-text-muted text-xs">
              {activeDay
                ? `Opened: ${new Date(activeDay.datetime_opened).toLocaleString()}`
                : 'Sales are currently blocked. Open a shift or configure an automatic schedule.'}
            </p>
          </div>
        </div>

        <div className="w-full md:w-auto flex justify-end">
          {activeDay ? (
            <button
              onClick={handleCloseShift}
              disabled={loading}
              className="w-full md:w-auto flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 text-white px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-md active:scale-95 disabled:opacity-50"
            >
              <StopCircle size={18} /> Close Active Shift
            </button>
          ) : (
            <button
              onClick={handleStartManualShift}
              disabled={loading}
              className="w-full md:w-auto flex items-center justify-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-6 py-3 rounded-xl font-bold text-sm transition-all shadow-md active:scale-95 disabled:opacity-50"
            >
              <PlayCircle size={18} /> Open Manual Shift
            </button>
          )}
        </div>
      </div>

      {/* Automatic Shift Schedules Section */}
      <div className="bg-surface rounded-3xl p-6 border border-border-light shadow-sm shrink-0">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-brand-orange" />
            <h3 className="text-lg font-bold text-text-main">Configured Automatic Shifts</h3>
          </div>
          <span className="text-xs text-text-muted font-mono">
            {schedules.length} SCHEDULES CONFIGURED
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {schedules.map(sched => (
            <div
              key={sched.id}
              className="p-4 rounded-2xl bg-bg-main border border-border-light flex flex-col justify-between hover:border-brand-orange/40 transition-all"
            >
              <div>
                <div className="flex justify-between items-start mb-2">
                  <h4 className="font-bold text-text-main text-base">{sched.name}</h4>
                  {isSuperOrAdmin && (
                    <button
                      onClick={() => handleDeleteSchedule(sched.id, sched.name)}
                      className="text-text-muted hover:text-red-500 p-1 transition-colors"
                      title="Delete Schedule"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 text-brand-orange font-mono font-bold text-sm mb-2">
                  <Clock size={15} />
                  <span>{sched.start_time.substring(0, 5)} → {sched.end_time.substring(0, 5)}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-border-light flex justify-between items-center text-[11px] text-text-muted">
                <span>Handover Grace:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">30 min buffer</span>
              </div>
            </div>
          ))}

          {schedules.length === 0 && (
            <div className="col-span-full py-8 text-center text-text-muted text-sm font-mono border border-dashed border-border-light rounded-2xl">
              No automatic shift schedules added. Click "+ Add Automatic Shift" to schedule automated shifts.
            </div>
          )}
        </div>
      </div>

      {/* Shift History Table */}
      <div className="bg-surface border border-border-light rounded-3xl shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex justify-between items-center">
          <h3 className="font-bold text-text-main text-sm">Shift Ledger History</h3>
          <span className="text-xs text-text-muted font-mono">{days.length} Recorded Shifts</span>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase tracking-wider font-mono">
                <th className="p-4 font-semibold">Shift Name</th>
                <th className="p-4 font-semibold">Type</th>
                <th className="p-4 font-semibold">Opened</th>
                <th className="p-4 font-semibold">Closed</th>
                <th className="p-4 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light text-sm">
              {days.map(day => (
                <tr key={day.id} className="hover:bg-gray-50 dark:hover:bg-stone-800/40 transition-colors">
                  <td className="p-4 font-bold text-text-main">{day.name} <span className="text-xs text-text-muted font-mono">#{day.id}</span></td>
                  <td className="p-4 text-xs font-mono uppercase text-text-muted">{day.shift_type}</td>
                  <td className="p-4 text-xs text-text-muted">{new Date(day.datetime_opened).toLocaleString()}</td>
                  <td className="p-4 text-xs text-text-muted">
                    {day.datetime_closed ? new Date(day.datetime_closed).toLocaleString() : '—'}
                  </td>
                  <td className="p-4 text-right">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${day.active_status ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-gray-100 text-gray-700 dark:bg-stone-800 dark:text-stone-300'}`}>
                      {day.active_status ? 'Active' : 'Closed'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Automatic Shift Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[999] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-surface p-6 sm:p-8 rounded-[2rem] w-full max-w-md shadow-2xl border border-border-light scale-in-center relative">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 dark:bg-stone-800 rounded-full"
            >
              <X size={18} />
            </button>

            <div className="text-center mb-6">
              <div className="w-14 h-14 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center mx-auto mb-2 border border-brand-orange/30">
                <Clock size={28} />
              </div>
              <h2 className="text-xl font-bold text-text-main">Add Automatic Shift</h2>
              <p className="text-xs text-text-muted mt-0.5">Automates shift opening and closing with zero RAM overhead.</p>
            </div>

            <form onSubmit={handleCreateSchedule} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Shift Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Morning Shift, Evening Shift, Night Bar"
                  value={scheduleName}
                  onChange={(e) => setScheduleName(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-text-main"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Starts At *</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-mono font-bold text-text-main"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Ends At *</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-mono font-bold text-text-main"
                  />
                </div>
              </div>

              <div className="p-3 bg-brand-orange-light/40 border border-brand-orange/20 rounded-xl text-xs text-text-main leading-relaxed">
                <span className="font-bold text-brand-orange">Handover Rule:</span> If no other shift follows immediately, this shift stays active for an extra <strong>30 minutes</strong> for handover reconciliation before closing.
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-xs hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold text-xs hover:bg-brand-orange-hover shadow-md shadow-brand-orange/25 transition-all active:scale-95"
                >
                  {loading ? 'Saving...' : 'Save Shift Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}