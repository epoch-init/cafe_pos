import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, Calendar, DollarSign, ShoppingBag,
  TrendingUp, Clock, Printer, Users, Utensils, AlertTriangle, Coffee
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

  const [dateRange, setDateRange] = useState({
    start_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchTableReport();
  }, [id, dateRange]);

  const fetchTableReport = async () => {
    setLoading(true);
    try {
      const res = await api.get(`tables/${id}/history/`, { params: dateRange });
      setReportData(res.data);
    } catch (error) {
      toast.error('Failed to load table order history.');
    } finally {
      setLoading(false);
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
    const fileName = generateUniqueFileName(`Table_${tableName}_Audit_${dateRange.start_date}_to_${dateRange.end_date}`);
    printReport(fileName, a4Html);
  };

  const setPreset = (days) => {
    const end = new Date().toISOString().split('T')[0];
    const start = new Date(new Date().setDate(new Date().getDate() - days)).toISOString().split('T')[0];
    setDateRange({ start_date: start, end_date: end });
  };

  const table = reportData?.table || {};
  const summary = reportData?.summary || {};
  const topItems = reportData?.top_items || [];
  const serverActivity = reportData?.server_activity || [];
  const orders = reportData?.orders || [];

  return (
    <div className="max-w-7xl mx-auto flex flex-col w-full space-y-4 sm:space-y-6 pb-12">

      {/* Top Header Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3.5 sm:gap-4 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 w-full sm:w-auto">
          <button
            onClick={() => navigate('/admin/floor')}
            className="p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-surface border border-border-light text-text-muted hover:text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors shadow-sm shrink-0"
            title="Back to Floor Tables"
          >
            <ArrowLeft size={18} className="sm:w-5 sm:h-5" />
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-text-main flex items-center gap-1.5 sm:gap-2 truncate">
                <Coffee size={20} className="text-brand-orange shrink-0 sm:w-6 sm:h-6" />
                <span>ጠረጴዛ {table.name || id}</span>
                <span className="hidden sm:inline font-normal text-text-muted">|</span>
                <span className="text-sm sm:text-base md:text-xl text-text-muted font-normal truncate">
                  {t('table_history') || 'Table History'}
                </span>
              </h1>

              <span className={`px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono font-bold uppercase shrink-0 ${table.status === 'occupied'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                }`}>
                {table.status === 'occupied' ? `Occupied (${table.running_total?.toFixed(2)} Nfk)` : 'Free'}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-text-muted mt-0.5 truncate">
              {t('table_history_desc') || 'Audit past orders, turnover, and revenue for this table'}
            </p>
          </div>
        </div>

        {/* Date Filter Controls & Action Buttons */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
          {/* Quick Presets */}
          <div className="flex items-center bg-surface p-1 rounded-xl border border-border-light shadow-sm w-full sm:w-auto">
            <button
              onClick={() => setPreset(0)}
              className="flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-text-muted hover:text-text-main hover:bg-bg-main transition-colors text-center"
            >
              Today
            </button>
            <button
              onClick={() => setPreset(7)}
              className="flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-text-muted hover:text-text-main hover:bg-bg-main transition-colors text-center"
            >
              7 Days
            </button>
            <button
              onClick={() => setPreset(30)}
              className="flex-1 sm:flex-initial px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold text-text-muted hover:text-text-main hover:bg-bg-main transition-colors text-center"
            >
              30 Days
            </button>
          </div>

          {/* Date Picker Inputs */}
          <div className="flex items-center justify-between sm:justify-start gap-1 sm:gap-1.5 bg-surface px-2.5 py-1.5 rounded-xl border border-border-light shadow-sm w-full sm:w-auto">
            <Calendar size={13} className="text-text-muted shrink-0" />
            <input
              type="date"
              value={dateRange.start_date}
              onChange={(e) => setDateRange(prev => ({ ...prev, start_date: e.target.value }))}
              className="w-[105px] sm:w-[115px] bg-transparent text-[11px] sm:text-xs font-semibold text-text-main outline-none cursor-pointer"
            />
            <span className="text-text-muted text-xs">→</span>
            <input
              type="date"
              value={dateRange.end_date}
              onChange={(e) => setDateRange(prev => ({ ...prev, end_date: e.target.value }))}
              className="w-[105px] sm:w-[115px] bg-transparent text-[11px] sm:text-xs font-semibold text-text-main outline-none cursor-pointer"
            />
          </div>

          {/* Print A4 Report Button */}
          <button
            onClick={handlePrintA4}
            disabled={loading || !reportData}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 sm:gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all disabled:opacity-50 shrink-0"
          >
            <Printer size={15} /> <span className="whitespace-nowrap">Print A4 / PDF</span>
          </button>
        </div>
      </div>

      {loading && (
        <div className="text-brand-orange font-bold text-xs sm:text-sm animate-pulse pl-1">
          Loading table order history...
        </div>
      )}

      {reportData && !loading && (
        <>
          {/* Executive KPI Cards (2x2 on Mobile, 4x1 on Desktop) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {/* Total Revenue */}
            <div className="bg-surface p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-border-light shadow-sm flex items-center gap-2.5 sm:gap-4 min-w-0">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-brand-orange-light text-brand-orange flex items-center justify-center shadow-sm shrink-0">
                <DollarSign size={20} className="sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-text-muted text-[10px] sm:text-xs font-bold uppercase tracking-wider truncate">Revenue</div>
                <div className="text-sm sm:text-xl md:text-2xl font-extrabold font-mono mt-0.5 text-brand-orange truncate">
                  ${summary.total_revenue?.toFixed(2)} <span className="text-[10px] sm:text-xs font-sans">Nfk</span>
                </div>
              </div>
            </div>

            {/* Orders Served */}
            <div className="bg-surface p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-border-light shadow-sm flex items-center gap-2.5 sm:gap-4 min-w-0">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm shrink-0">
                <ShoppingBag size={20} className="sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-text-muted text-[10px] sm:text-xs font-bold uppercase tracking-wider truncate">{t('turnover_orders') || 'Orders'}</div>
                <div className="text-sm sm:text-xl md:text-2xl font-extrabold font-mono mt-0.5 text-text-main truncate">
                  {summary.total_orders || 0} <span className="text-[10px] sm:text-xs font-sans font-normal text-text-muted">rounds</span>
                </div>
              </div>
            </div>

            {/* Average Ticket */}
            <div className="bg-surface p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-border-light shadow-sm flex items-center gap-2.5 sm:gap-4 min-w-0">
              <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm shrink-0">
                <TrendingUp size={20} className="sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-text-muted text-[10px] sm:text-xs font-bold uppercase tracking-wider truncate">Avg Ticket</div>
                <div className="text-sm sm:text-xl md:text-2xl font-extrabold font-mono mt-0.5 text-emerald-600 dark:text-emerald-400 truncate">
                  ${summary.avg_ticket?.toFixed(2)} <span className="text-[10px] sm:text-xs font-sans">Nfk</span>
                </div>
              </div>
            </div>

            {/* Voided Orders */}
            <div className={`p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border shadow-sm flex items-center gap-2.5 sm:gap-4 min-w-0 ${summary.void_count > 0 ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900' : 'bg-surface border-border-light'}`}>
              <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-sm shrink-0 ${summary.void_count > 0 ? 'bg-rose-100 dark:bg-rose-900 text-rose-600 dark:text-rose-300' : 'bg-gray-100 dark:bg-stone-800 text-text-muted'}`}>
                <AlertTriangle size={20} className="sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-text-muted text-[10px] sm:text-xs font-bold uppercase tracking-wider truncate">Voids</div>
                <div className={`text-sm sm:text-xl md:text-2xl font-extrabold font-mono mt-0.5 truncate ${summary.void_count > 0 ? 'text-rose-500' : 'text-text-main'}`}>
                  {summary.void_count || 0} <span className="text-[10px] sm:text-xs font-sans font-normal text-text-muted">(${summary.void_amount?.toFixed(0)})</span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Content Columns (Stacked on Mobile, 2 Columns on Large Screens) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">

            {/* Left Column: Popular Items at Table & Staff Assigned */}
            <div className="space-y-4 sm:space-y-6">

              {/* Top Items Table */}
              <div className="bg-surface border border-border-light rounded-2xl sm:rounded-3xl shadow-sm flex flex-col overflow-hidden">
                <div className="p-3.5 sm:p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                  <span className="font-bold text-text-main text-xs sm:text-sm flex items-center gap-2">
                    <Utensils size={15} className="text-brand-orange" />
                    {t('top_items_at_table') || 'Popular Items at this Table'} ({topItems.length})
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[280px] sm:max-h-[320px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider text-[10px]">
                        <th className="p-2.5 sm:p-3">Item Description</th>
                        <th className="p-2.5 sm:p-3 text-right">Qty</th>
                        <th className="p-2.5 sm:p-3 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-light font-mono text-[11px] sm:text-xs">
                      {topItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                          <td className="p-2.5 sm:p-3 font-bold font-sans text-text-main break-words max-w-[140px] sm:max-w-none">
                            {item.name}
                          </td>
                          <td className="p-2.5 sm:p-3 text-right font-bold text-text-main">{item.qty}</td>
                          <td className="p-2.5 sm:p-3 text-right font-bold text-brand-orange whitespace-nowrap">
                            ${item.revenue.toFixed(2)} Nfk
                          </td>
                        </tr>
                      ))}
                      {topItems.length === 0 && (
                        <tr>
                          <td colSpan="3" className="p-6 text-center text-text-muted font-sans text-xs">
                            No item sales recorded at this table in this range.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Staff Assigned Table */}
              <div className="bg-surface border border-border-light rounded-2xl sm:rounded-3xl shadow-sm flex flex-col overflow-hidden">
                <div className="p-3.5 sm:p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                  <span className="font-bold text-text-main text-xs sm:text-sm flex items-center gap-2">
                    <Users size={15} className="text-brand-orange" />
                    {t('servers_at_table') || 'Staff Assigned'} ({serverActivity.length})
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[220px] sm:max-h-[260px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider text-[10px]">
                        <th className="p-2.5 sm:p-3">Staff Member</th>
                        <th className="p-2.5 sm:p-3 text-right">Orders</th>
                        <th className="p-2.5 sm:p-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-light font-mono text-[11px] sm:text-xs">
                      {serverActivity.map((s, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                          <td className="p-2.5 sm:p-3 font-bold font-sans text-text-main truncate">
                            @{s.username}
                          </td>
                          <td className="p-2.5 sm:p-3 text-right text-text-main">{s.orders}</td>
                          <td className="p-2.5 sm:p-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                            ${s.revenue.toFixed(2)} Nfk
                          </td>
                        </tr>
                      ))}
                      {serverActivity.length === 0 && (
                        <tr>
                          <td colSpan="3" className="p-6 text-center text-text-muted font-sans text-xs">
                            No server history recorded.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

            {/* Right Column: Historical Orders Audit Trail */}
            <div className="bg-surface border border-border-light rounded-2xl sm:rounded-3xl shadow-sm flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                <span className="font-bold text-text-main text-xs sm:text-sm flex items-center gap-2">
                  <Clock size={15} className="text-brand-orange" />
                  Table Orders Audit Trail ({orders.length})
                </span>
                <span className="text-[11px] text-text-muted font-mono">{orders.length} Records</span>
              </div>

              <div className="overflow-y-auto max-h-[460px] sm:max-h-[600px] divide-y divide-border-light text-xs font-mono">
                {orders.map((o) => (
                  <div key={o.id} className={`p-3 sm:p-4 transition-colors ${o.is_void ? 'bg-rose-50/40 dark:bg-rose-950/20' : 'hover:bg-gray-50/50 dark:hover:bg-stone-800/30'}`}>
                    <div className="flex justify-between items-start mb-1 gap-2">
                      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                        <span className={`font-bold text-xs sm:text-sm font-sans ${o.is_void ? 'line-through text-rose-500' : 'text-text-main'}`}>
                          Order #{o.id}
                        </span>
                        <span className="text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md bg-bg-main border border-border-light font-bold uppercase">
                          {o.payment_method}
                        </span>
                        {o.is_void && (
                          <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200">
                            VOIDED
                          </span>
                        )}
                      </div>

                      <span className={`font-extrabold text-xs sm:text-sm whitespace-nowrap ${o.is_void ? 'line-through text-rose-500' : 'text-brand-orange'}`}>
                        ${o.total.toFixed(2)} Nfk
                      </span>
                    </div>

                    <div className="text-[10px] sm:text-[11px] text-text-muted mb-2 flex items-center justify-between flex-wrap gap-1">
                      <span>{new Date(o.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</span>
                      <span>Server: <strong>@{o.server_username}</strong></span>
                    </div>

                    {o.is_void && o.void_reason && (
                      <div className="text-[10px] sm:text-[11px] text-rose-600 dark:text-rose-400 font-sans italic mb-2">
                        Reason: {o.void_reason}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1 sm:gap-1.5 pt-1 border-t border-border-light/60">
                      {o.items?.map((it, idx) => (
                        <span key={idx} className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded-md bg-bg-main text-text-main border border-border-light font-sans truncate max-w-full">
                          <strong>{it.qty}x</strong> {it.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}

                {orders.length === 0 && (
                  <div className="p-8 sm:p-12 text-center text-text-muted font-sans text-xs">
                    No order transactions recorded for this table in this date range.
                  </div>
                )}
              </div>
            </div>

          </div>
        </>
      )}

    </div>
  );
}