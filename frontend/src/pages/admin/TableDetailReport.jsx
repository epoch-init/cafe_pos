import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, ChevronDown, DollarSign, ShoppingBag,
  TrendingUp, Clock, Printer, Users, Utensils, AlertTriangle, Coffee, Calendar
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useVenueStore from '../../store/venueStore';
import { printReport, generateUniqueFileName } from '../../lib/printUtils';
import { generateTableAuditA4Html } from '../../lib/receiptTemplate';

export default function TableDetailReport() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';

  // Selection state
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [isCustomDate, setIsCustomDate] = useState(false);
  const [dateRange, setDateRange] = useState({
    start_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTableReport();
  }, [id, selectedShiftId, dateRange, isCustomDate]);

  const fetchTableReport = async () => {
    setLoading(true);
    try {
      const params = {};
      if (isCustomDate) {
        params.start_date = dateRange.start_date;
        params.end_date = dateRange.end_date;
        params.shift_id = 'all';
      } else if (selectedShiftId) {
        params.shift_id = selectedShiftId;
      }

      const res = await api.get(`tables/${id}/history/`, { params });
      setReportData(res.data);

      // Auto-select the active or current shift id if none selected yet
      if (!selectedShiftId && !isCustomDate && res.data?.selected_shift) {
        setSelectedShiftId(res.data.selected_shift.id);
      }
    } catch (error) {
      toast.error('Failed to load table orders.');
    } finally {
      setLoading(false);
    }
  };

  const handleShiftSelectChange = (e) => {
    const val = e.target.value;
    if (val === 'custom_date') {
      setIsCustomDate(true);
    } else {
      setIsCustomDate(false);
      setSelectedShiftId(val);
    }
  };

  const handlePrintA4 = () => {
    if (!reportData) return;
    const a4Html = generateTableAuditA4Html({
      venueName,
      reportData,
      dateRange
    });
    const tableName = (reportData.table?.name || 'Table').replace(/[^a-zA-Z0-9_-]/g, '_');
    const shiftTag = reportData.selected_shift ? `Shift_${reportData.selected_shift.id}` : 'Report';
    const fileName = generateUniqueFileName(`Table_${tableName}_${shiftTag}`);
    printReport(fileName, a4Html);
  };

  const table = reportData?.table || {};
  const shifts = reportData?.shifts || [];
  const selectedShift = reportData?.selected_shift;
  const summary = reportData?.summary || {};
  const topItems = reportData?.top_items || [];
  const serverActivity = reportData?.server_activity || [];
  const orders = reportData?.orders || [];

  return (
    <div className="max-w-6xl mx-auto flex flex-col w-full space-y-4 sm:space-y-6 pb-12">

      {/* 1. SIMPLE TOP HEADER */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/admin/floor')}
            className="p-2 sm:p-2.5 rounded-2xl bg-surface border border-border-light text-text-muted hover:text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors shadow-sm flex items-center gap-1.5"
            title="Back to Tables"
          >
            <ArrowLeft size={18} />
            <span className="text-xs font-bold sm:hidden">{t('back') || 'Back'}</span>
          </button>

          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-text-main flex items-center gap-2">
                <Coffee size={22} className="text-brand-orange shrink-0" />
                ጠረጴዛ {table.name || id}
              </h1>

              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${table.status === 'occupied'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                }`}>
                {table.status === 'occupied' ? `Occupied (${table.running_total?.toFixed(2)} Nfk)` : 'Free'}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              {t('table_history_desc') || 'View all food and drink orders served at this table by shift'}
            </p>
          </div>
        </div>

        {/* Print Button */}
        <button
          onClick={handlePrintA4}
          disabled={loading || !reportData}
          className="w-full sm:w-auto flex items-center justify-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-5 py-2.5 rounded-2xl font-bold text-xs sm:text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all disabled:opacity-50 shrink-0"
        >
          <Printer size={16} />
          <span>{t('print_receipt') || 'Print Report'}</span>
        </button>
      </div>

      {/* 2. PROMINENT SHIFT SELECTOR BAR (Clean, Big, Easy for Anyone to Tap) */}
      <div className="bg-surface p-4 rounded-3xl border border-border-light shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex-1 flex flex-col sm:flex-row items-start sm:items-center gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-text-muted font-mono shrink-0 pl-1">
            {t('select_shift') || 'Select Shift'}:
          </label>

          <div className="relative w-full sm:w-auto flex-1 max-w-lg">
            <select
              value={isCustomDate ? 'custom_date' : (selectedShiftId || selectedShift?.id || '')}
              onChange={handleShiftSelectChange}
              className="w-full appearance-none bg-bg-main border-2 border-border-light focus:border-brand-orange text-text-main font-bold text-xs sm:text-sm rounded-2xl pl-3.5 pr-10 py-3 outline-none cursor-pointer shadow-inner"
            >
              {shifts.map((s) => {
                const openDate = new Date(s.datetime_opened).toLocaleDateString([], { day: '2-digit', month: '2-digit' });
                const openTime = new Date(s.datetime_opened).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const closeTime = s.datetime_closed ? new Date(s.datetime_closed).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                const timeSpan = s.datetime_closed ? `${openTime} - ${closeTime}` : `Started ${openTime}`;
                const statusBadge = s.active_status ? '● ACTIVE' : '[CLOSED]';

                return (
                  <option key={s.id} value={s.id}>
                    Shift #{s.id}: {s.name} ({openDate}, {timeSpan}) {statusBadge}
                  </option>
                );
              })}
              <option value="custom_date">📅 {t('all_shifts_custom') || 'Custom Date Range...'}</option>
            </select>
            <ChevronDown size={18} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          </div>
        </div>

        {/* Optional Custom Date Range Inputs (Only Shown When 'Custom Date' is Selected) */}
        {isCustomDate && (
          <div className="flex items-center gap-1.5 bg-bg-main p-2 rounded-2xl border border-border-light text-xs font-bold text-text-main animate-in fade-in">
            <Calendar size={14} className="text-brand-orange shrink-0 ml-1" />
            <input
              type="date"
              value={dateRange.start_date}
              onChange={(e) => setDateRange((prev) => ({ ...prev, start_date: e.target.value }))}
              className="bg-transparent outline-none cursor-pointer"
            />
            <span>→</span>
            <input
              type="date"
              value={dateRange.end_date}
              onChange={(e) => setDateRange((prev) => ({ ...prev, end_date: e.target.value }))}
              className="bg-transparent outline-none cursor-pointer"
            />
          </div>
        )}
      </div>

      {loading && (
        <div className="text-brand-orange font-bold text-xs sm:text-sm animate-pulse pl-1">
          Loading orders...
        </div>
      )}

      {reportData && !loading && (
        <>
          {/* 3. THREE LARGE, HIGH-CONTRAST SUMMARY CARDS (Simple & Uncluttered) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {/* Total Sales */}
            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-13 h-13 rounded-2xl bg-brand-orange-light text-brand-orange flex items-center justify-center shrink-0 border border-brand-orange/20">
                <DollarSign size={26} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">
                  {t('total_money') || 'Total Sales'}
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono mt-0.5 text-brand-orange">
                  {summary.total_revenue?.toFixed(2)} <span className="text-xs font-sans font-bold">Nfk</span>
                </div>
              </div>
            </div>

            {/* Orders Served */}
            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-13 h-13 rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <ShoppingBag size={26} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">
                  {t('orders_count') || 'Orders Served'}
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono mt-0.5 text-text-main">
                  {summary.total_orders || 0} <span className="text-xs font-sans font-normal text-text-muted">rounds</span>
                </div>
              </div>
            </div>

            {/* Average Bill */}
            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-13 h-13 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <TrendingUp size={26} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">
                  {t('average_bill') || 'Average Bill'}
                </div>
                <div className="text-2xl sm:text-3xl font-black font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
                  {summary.avg_ticket?.toFixed(2)} <span className="text-xs font-sans font-bold">Nfk</span>
                </div>
              </div>
            </div>
          </div>

          {/* Voided Notice Banner if any orders were voided */}
          {summary.void_count > 0 && (
            <div className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-900 rounded-2xl flex items-center justify-between text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2">
                <AlertTriangle size={18} className="text-rose-500 shrink-0" />
                <span>
                  <strong>{summary.void_count} Cancelled Order(s)</strong> at this table during this shift.
                </span>
              </div>
              <span className="font-mono font-bold">-${summary.void_amount?.toFixed(2)} Nfk</span>
            </div>
          )}

          {/* 4. ORDERS LIST & SUMMARY SECTIONS */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

            {/* Orders Ledger (Takes 2 Columns on Desktop) */}
            <div className="lg:col-span-2 bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
              <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                <span className="font-bold text-text-main text-sm flex items-center gap-2">
                  <Clock size={16} className="text-brand-orange" />
                  {t('turnover_orders') || 'Orders Served'} ({orders.length})
                </span>
                {selectedShift && (
                  <span className="text-xs text-text-muted font-mono">
                    Shift #{selectedShift.id}
                  </span>
                )}
              </div>

              <div className="divide-y divide-border-light overflow-y-auto max-h-[550px]">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className={`p-4 transition-colors ${o.is_void ? 'bg-rose-50/40 dark:bg-rose-950/20' : 'hover:bg-gray-50/50 dark:hover:bg-stone-800/30'}`}
                  >
                    <div className="flex justify-between items-start mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className={`font-bold text-sm ${o.is_void ? 'line-through text-rose-500' : 'text-text-main'}`}>
                          Order #{o.id}
                        </span>

                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${o.is_void
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200'
                            : o.is_paid
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}>
                          {o.is_void ? 'CANCELLED' : o.is_paid ? 'PAID' : 'OPEN TAB'}
                        </span>

                        <span className="text-[10px] font-mono text-text-muted uppercase">
                          ({o.payment_method})
                        </span>
                      </div>

                      <span className={`font-black font-mono text-base ${o.is_void ? 'line-through text-rose-500' : 'text-brand-orange'}`}>
                        {o.total?.toFixed(2)} Nfk
                      </span>
                    </div>

                    <div className="text-xs text-text-muted mb-2.5 flex items-center gap-1.5 font-mono">
                      <span>{new Date(o.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      <span>•</span>
                      <span>Server: <strong>@{o.server_username}</strong></span>
                    </div>

                    {o.is_void && o.void_reason && (
                      <div className="text-xs text-rose-600 dark:text-rose-400 font-sans italic mb-2">
                        Reason: {o.void_reason}
                      </div>
                    )}

                    {/* Ordered Items Chips */}
                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border-light/60">
                      {o.items?.map((it, idx) => (
                        <span
                          key={idx}
                          className="text-xs px-2.5 py-1 rounded-xl bg-bg-main text-text-main border border-border-light font-medium"
                        >
                          <strong>{it.qty}x</strong> {it.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}

                {orders.length === 0 && (
                  <div className="p-12 text-center text-text-muted font-sans text-sm">
                    {t('no_orders_in_shift') || 'No orders were placed on this table during this shift.'}
                  </div>
                )}
              </div>
            </div>

            {/* Popular Items & Staff Breakdown (1 Column on Desktop) */}
            <div className="space-y-6">

              {/* Popular Items at Table */}
              <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
                <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40">
                  <span className="font-bold text-text-main text-sm flex items-center gap-2">
                    <Utensils size={16} className="text-brand-orange" />
                    {t('top_items_at_table') || 'Items Ordered at this Table'}
                  </span>
                </div>

                <div className="p-3 divide-y divide-border-light max-h-[260px] overflow-y-auto">
                  {topItems.map((item, idx) => (
                    <div key={idx} className="py-2.5 px-2 flex justify-between items-center text-xs">
                      <div>
                        <div className="font-bold text-text-main">{item.name}</div>
                        <div className="text-[11px] text-text-muted font-mono">{item.qty} portions sold</div>
                      </div>
                      <div className="font-bold font-mono text-brand-orange">
                        {item.revenue?.toFixed(2)} Nfk
                      </div>
                    </div>
                  ))}

                  {topItems.length === 0 && (
                    <div className="py-8 text-center text-text-muted text-xs">
                      No items recorded.
                    </div>
                  )}
                </div>
              </div>

              {/* Staff Who Served */}
              <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
                <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40">
                  <span className="font-bold text-text-main text-sm flex items-center gap-2">
                    <Users size={16} className="text-brand-orange" />
                    {t('servers_at_table') || 'Waitstaff Who Served'}
                  </span>
                </div>

                <div className="p-3 divide-y divide-border-light max-h-[220px] overflow-y-auto">
                  {serverActivity.map((s, idx) => (
                    <div key={idx} className="py-2.5 px-2 flex justify-between items-center text-xs">
                      <div>
                        <div className="font-bold text-text-main">@{s.username}</div>
                        <div className="text-[11px] text-text-muted font-mono">{s.orders} orders served</div>
                      </div>
                      <div className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                        {s.revenue?.toFixed(2)} Nfk
                      </div>
                    </div>
                  ))}

                  {serverActivity.length === 0 && (
                    <div className="py-8 text-center text-text-muted text-xs">
                      No staff activity.
                    </div>
                  )}
                </div>
              </div>

            </div>

          </div>
        </>
      )}

    </div>
  );
}