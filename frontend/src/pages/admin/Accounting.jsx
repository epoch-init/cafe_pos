import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CalendarDays, PlayCircle, StopCircle, Clock, Plus, Trash2, X,
  Sparkles, AlertTriangle, Layers, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Accounting() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const [days, setDays] = useState([]);
  const [activeDay, setActiveDay] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [inGracePeriod, setInGracePeriod] = useState(false);
  const [loading, setLoading] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [scheduleName, setScheduleName] = useState('');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('16:00');
  const [endDayOffset, setEndDayOffset] = useState(0);

  const isSuperAdmin = user?.role === 'superadmin' || user?.is_superuser;
  const currentHour = new Date().getHours();

  useEffect(() => {
    fetchInitialData();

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
      }
    } catch (error) {
      toast.error('Failed to load shift and accounting data');
    }
  };

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleName.trim()) return toast.error('Shift name is required.');

    const startH = parseInt(startTime.split(':')[0]);
    const startM = parseInt(startTime.split(':')[1]);
    const endH = parseInt(endTime.split(':')[0]);
    const endM = parseInt(endTime.split(':')[1]);
    const offset = parseInt(endDayOffset) || 0;

    const startTotalMin = startH * 60 + startM;
    const endTotalMin = endH * 60 + endM;

    // Strict validation check: Same day shift cannot end before or at start time
    if (offset === 0 && startTotalMin >= endTotalMin) {
      toast.error(
        `Invalid Shift Hours: A same-day shift starting at ${startTime} cannot end at ${endTime}. Please select "Next Day (+1 Day)" for overnight shifts.`,
        { duration: 5500, icon: '⚠️' }
      );
      return;
    }

    setLoading(true);
    try {
      await api.post('shift-schedules/', {
        name: scheduleName.trim(),
        start_time: startTime,
        end_time: endTime,
        end_day_offset: offset,
        is_active: true
      });
      toast.success(`Automatic Shift "${scheduleName}" created!`);
      setIsModalOpen(false);
      setScheduleName('');
      setStartTime('08:00');
      setEndTime('16:00');
      setEndDayOffset(0);
      fetchInitialData();
    } catch (error) {
      const errDetail = error.response?.data?.non_field_errors?.[0] || error.response?.data?.error || 'Failed to create shift schedule.';
      toast.error(errDetail);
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

  // Helper function to check if a specific hour (0-23) falls inside this schedule
  const isHourInSchedule = (sched, hour) => {
    const sH = parseInt(sched.start_time.split(':')[0]);
    const eH = parseInt(sched.end_time.split(':')[0]);
    const eM = parseInt(sched.end_time.split(':')[1]);
    const effectiveEndH = eM > 0 ? eH + 1 : eH;
    const offset = sched.end_day_offset || 0;

    if (offset === 0) {
      return hour >= sH && hour < effectiveEndH;
    } else {
      // Overnight (crossover midnight): Active from start_time until 23:59 AND 00:00 until end_time
      return hour >= sH || hour < effectiveEndH;
    }
  };

  const formatHoursDuration = (sched) => {
    const sH = parseInt(sched.start_time.split(':')[0]);
    const sM = parseInt(sched.start_time.split(':')[1]);
    const eH = parseInt(sched.end_time.split(':')[0]);
    const eM = parseInt(sched.end_time.split(':')[1]);
    const offset = sched.end_day_offset || 0;

    let startMinutes = sH * 60 + sM;
    let endMinutes = offset * 24 * 60 + (eH * 60 + eM);
    let diffMinutes = endMinutes - startMinutes;
    if (diffMinutes < 0) diffMinutes += 24 * 60;

    const hours = Math.floor(diffMinutes / 60);
    const mins = diffMinutes % 60;
    return mins > 0 ? `${hours}h ${mins}m` : `${hours} hrs`;
  };

  const hoursArray = useMemo(() => Array.from({ length: 24 }, (_, i) => i), []);

  return (
    <div className="max-w-7xl mx-auto h-full flex flex-col space-y-6 pb-8">

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main flex items-center gap-2">
            {t('shifts_accounting')}
          </h1>
          <p className="text-text-muted text-sm">{t('shifts_desc')}</p>
        </div>

        {isSuperAdmin && (
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all"
          >
            <Plus size={18} /> {t('add_automatic_shift')}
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

        {isSuperAdmin && (
          <div className="w-full md:w-auto flex justify-end">
            {activeDay ? (
              <button
                onClick={handleCloseShift}
                disabled={loading}
                className="w-full md:w-auto flex items-center justify-center gap-2 bg-red-500 hover:bg-red-600 text-white px-6 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-md active:scale-95 disabled:opacity-50"
              >
                <StopCircle size={18} /> {t('close_active_shift')}
              </button>
            ) : (
              <button
                onClick={handleStartManualShift}
                disabled={loading}
                className="w-full md:w-auto flex items-center justify-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-6 py-3 rounded-xl font-bold text-xs sm:text-sm transition-all shadow-md active:scale-95 disabled:opacity-50"
              >
                <PlayCircle size={18} /> {t('open_manual_shift')}
              </button>
            )}
          </div>
        )}
      </div>

      {/* 24-HOUR VISUAL TIMELINE SHIFT SCHEDULE TABLE */}
      <div className="bg-surface rounded-3xl p-5 sm:p-6 border border-border-light shadow-sm shrink-0 flex flex-col space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-border-light pb-3">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-brand-orange" />
            <h3 className="text-base sm:text-lg font-bold text-text-main">{t('configured_shifts')}</h3>
            <span className="text-xs text-text-muted font-mono">({schedules.length} configured)</span>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono text-text-muted">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-brand-orange" />
              <span>Shift Coverage</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-500 animate-pulse" />
              <span>Current Hour ({String(currentHour).padStart(2, '0')}:00)</span>
            </div>
          </div>
        </div>

        {/* 24-Hour Timeline Grid Container */}
        <div className="overflow-x-auto">
          <div className="min-w-[980px] space-y-2.5 py-1">

            {/* Hour Header Bar (00:00 - 23:00) */}
            <div className="grid grid-cols-[200px_repeat(24,1fr)_80px] items-center text-[10px] font-mono font-bold text-text-muted pb-1 border-b border-border-light px-2">
              <span className="uppercase tracking-wider">Shift Name & Hours</span>
              {hoursArray.map(h => (
                <span
                  key={h}
                  className={`text-center py-1 rounded ${h === currentHour ? 'bg-amber-500/20 text-brand-orange font-black' : ''}`}
                  title={`${String(h).padStart(2, '0')}:00`}
                >
                  {String(h).padStart(2, '0')}
                </span>
              ))}
              <span className="text-right pr-2">Action</span>
            </div>

            {/* Schedule Rows */}
            {schedules.map(sched => {
              const durationStr = formatHoursDuration(sched);
              const isOvernight = sched.end_day_offset > 0;

              return (
                <div
                  key={sched.id}
                  className="grid grid-cols-[200px_repeat(24,1fr)_80px] items-center p-2 rounded-2xl bg-bg-main border border-border-light hover:border-brand-orange/40 transition-all group"
                >
                  {/* Left Column: Title, Times, Badge */}
                  <div className="pr-3 min-w-0">
                    <div className="font-bold text-xs sm:text-sm text-text-main truncate leading-tight">
                      {sched.name}
                    </div>
                    <div className="text-[11px] font-mono text-text-muted flex items-center gap-1.5 mt-0.5">
                      <span className="font-semibold text-brand-orange">
                        {sched.start_time.substring(0, 5)} → {sched.end_time.substring(0, 5)}
                      </span>
                      {isOvernight && (
                        <span className="text-[9px] px-1.5 py-0.2 rounded font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          +1D
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-text-muted font-mono">{durationStr}</div>
                  </div>

                  {/* 24 Hourly Cells */}
                  {hoursArray.map(hour => {
                    const active = isHourInSchedule(sched, hour);
                    const isNow = hour === currentHour;

                    return (
                      <div key={hour} className="px-0.5 py-1.5 flex items-center justify-center">
                        <div
                          className={`w-full h-7 rounded-md transition-all flex items-center justify-center ${active
                            ? isNow
                              ? 'bg-brand-orange text-white shadow-sm ring-2 ring-amber-300 font-mono text-[9px] font-bold'
                              : 'bg-brand-orange/85 hover:bg-brand-orange'
                            : isNow
                              ? 'bg-amber-500/20 border border-amber-500/40'
                              : 'bg-surface border border-border-light/70'
                            }`}
                          title={`${sched.name}: ${String(hour).padStart(2, '0')}:00 - ${active ? 'Active Shift Hour' : 'Off-Duty'}`}
                        >
                          {active && (hour === parseInt(sched.start_time.split(':')[0]) || hour === parseInt(sched.end_time.split(':')[0])) ? (
                            <span className="text-[8px] text-white font-mono font-bold scale-90">
                              {hour === parseInt(sched.start_time.split(':')[0]) ? '▶' : '■'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}

                  {/* Right Column: Delete Action */}
                  <div className="flex justify-end pr-1">
                    {isSuperAdmin && (
                      <button
                        onClick={() => handleDeleteSchedule(sched.id, sched.name)}
                        className="text-text-muted hover:text-red-500 p-2 hover:bg-surface rounded-xl transition-colors"
                        title="Delete Schedule"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {schedules.length === 0 && (
              <div className="py-8 text-center text-text-muted text-xs sm:text-sm font-mono border border-dashed border-border-light rounded-2xl">
                No automatic shift schedules added. Click &quot;Add Automatic Shift&quot; to configure your timeline.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Shift History Table */}
      <div className="bg-surface border border-border-light rounded-3xl shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex justify-between items-center">
          <h3 className="font-bold text-text-main text-xs sm:text-sm">{t('shift_ledger_history')}</h3>
          <span className="text-xs text-text-muted font-mono">{days.length} Shifts</span>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase tracking-wider font-mono">
                <th className="p-4 font-semibold">{t('station_name')}</th>
                <th className="p-4 font-semibold">{t('category')}</th>
                <th className="p-4 font-semibold">{t('date')} Opened</th>
                <th className="p-4 font-semibold">{t('date')} Closed</th>
                <th className="p-4 font-semibold text-right">{t('status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light text-xs sm:text-sm">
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

      {/* HIK-Style Multi-Day Shift Schedule Modal with Logical Checks */}
      {isSuperAdmin && isModalOpen && (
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
              <h2 className="text-xl font-bold text-text-main">{t('add_automatic_shift')}</h2>
              <p className="text-xs text-text-muted mt-0.5">Configure 24-hour shift schedule with automated handover buffer.</p>
            </div>

            <form onSubmit={handleCreateSchedule} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Shift Name *</label>
                <input
                  type="text"
                  required
                  placeholder={t('shift_name_placeholder')}
                  value={scheduleName}
                  onChange={(e) => setScheduleName(e.target.value)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-text-main"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                    {t('starts_at')}
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-mono font-bold text-text-main"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                    {t('ends_at')}
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-mono font-bold text-text-main"
                  />
                </div>
              </div>

              {/* HIK-Style Multi-Day Shift Span Selector */}
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">
                  {t('end_day_type')}
                </label>
                <select
                  value={endDayOffset}
                  onChange={(e) => setEndDayOffset(parseInt(e.target.value) || 0)}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-text-main cursor-pointer"
                >
                  <option value={0}>{t('current_day')}</option>
                  <option value={1}>{t('next_day_offset')}</option>
                  <option value={2}>{t('two_days_offset')}</option>
                </select>

                {/* Real-time warning alert if user selects logically invalid same-day hours */}
                {parseInt(endDayOffset) === 0 && startTime >= endTime && (
                  <div className="mt-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs flex items-start gap-1.5">
                    <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                    <span>
                      <strong>Logical Mismatch:</strong> Shift ends ({endTime}) before or at start time ({startTime}). Choose <strong>Next Day (+1 Day)</strong> for overnight shifts.
                    </span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-3 bg-gray-100 dark:bg-stone-800 text-text-muted rounded-xl font-bold text-xs hover:bg-gray-200 transition-colors"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-[2] py-3 bg-brand-orange text-white rounded-xl font-bold text-xs hover:bg-brand-orange-hover shadow-md shadow-brand-orange/25 transition-all active:scale-95 disabled:opacity-50"
                >
                  {loading ? 'Saving...' : t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}