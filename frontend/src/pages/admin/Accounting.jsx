import { useState, useEffect } from 'react';
import { CalendarDays, PlayCircle, StopCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';

export default function Accounting() {
  const [days, setDays] = useState([]);
  const [activeDay, setActiveDay] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchDays();
  }, []);

  const fetchDays = async () => {
    try {
      const res = await api.get('accounting-days/');
      setDays(res.data);
      const active = res.data.find(d => d.active_status === true);
      setActiveDay(active || null);
    } catch (error) {
      toast.error('Failed to load accounting days');
    }
  };

  const handleStartShift = async () => {
    setLoading(true);
    try {
      await api.post('accounting-days/', { active_status: true });
      toast.success('New shift opened successfully!');
      fetchDays();
    } catch (error) {
      toast.error('Failed to open shift');
    } finally {
      setLoading(false);
    }
  };

  const handleCloseShift = async () => {
    if (!window.confirm('Are you sure you want to close the current shift and instantly start a new one?')) return;
    setLoading(true);
    try {
      await api.post('accounting-days/close_active_day/');
      toast.success('Shift closed and new shift opened!');
      fetchDays();
    } catch (error) {
      toast.error('Failed to close shift');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto h-full flex flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-text-main">Accounting Days (Shifts)</h1>
        <p className="text-text-muted text-sm">Manage open shifts to track daily revenue securely.</p>
      </div>

      {/* Active Shift Card */}
      <div className="bg-surface rounded-2xl p-6 md:p-8 shadow-sm border border-border-light mb-8 flex flex-col md:flex-row items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-4">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center text-white shadow-md ${activeDay ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}>
            <CalendarDays size={28} />
          </div>
          <div>
            <h2 className="text-xl font-bold text-text-main">
              {activeDay ? `Shift #${activeDay.id} is Active` : 'No Active Shift'}
            </h2>
            <p className="text-text-muted text-sm">
              {activeDay
                ? `Opened: ${new Date(activeDay.datetime_opened).toLocaleString()}`
                : 'Sales are currently blocked. Open a shift to resume operations.'}
            </p>
          </div>
        </div>

        <div>
          {activeDay ? (
            <button
              onClick={handleCloseShift}
              disabled={loading}
              className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-6 py-3 rounded-xl font-bold transition-all shadow-md active:scale-95 disabled:opacity-50"
            >
              <StopCircle size={20} /> Close Current Shift
            </button>
          ) : (
            <button
              onClick={handleStartShift}
              disabled={loading}
              className="flex items-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-6 py-3 rounded-xl font-bold transition-all shadow-md active:scale-95 disabled:opacity-50"
            >
              <PlayCircle size={20} /> Open New Shift
            </button>
          )}
        </div>
      </div>

      {/* History Table */}
      <h3 className="text-lg font-bold text-text-main mb-4 shrink-0">Shift History</h3>
      <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase tracking-wider">
                <th className="p-4 font-semibold">Shift ID</th>
                <th className="p-4 font-semibold">Time Opened</th>
                <th className="p-4 font-semibold">Time Closed</th>
                <th className="p-4 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light">
              {days.map(day => (
                <tr key={day.id} className="hover:bg-gray-50">
                  <td className="p-4 font-bold text-text-main">#{day.id}</td>
                  <td className="p-4 text-text-muted">{new Date(day.datetime_opened).toLocaleString()}</td>
                  <td className="p-4 text-text-muted">
                    {day.datetime_closed ? new Date(day.datetime_closed).toLocaleString() : '—'}
                  </td>
                  <td className="p-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${day.active_status ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                      {day.active_status ? 'Active' : 'Closed'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}