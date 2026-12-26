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
    <div className="max-w-7xl mx-auto flex flex-col h-full space-y-6 pb-8">

      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/admin/floor')}
            className="p-2.5 rounded-2xl bg-surface border border-border-light text-text-muted hover:text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors shadow-sm"
            title="Back to Floor Tables"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-2xl font-bold text-text-main flex items-center gap-2">
                <Coffee size={24} className="text-brand-orange" />
                ጠረጴዛ {table.name || id} — {t('table_history') || 'Table History'}
              </h1>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${table.status === 'occupied'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                }`}>
                {table.status === 'occupied' ? `Occupied (${table.running_total?.toFixed(2)} Nfk)` : 'Free'}
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              {t('table_history_desc') || 'Audit past orders, turnover, and revenue for this table'}
            </p>
          </div>
        </div>

        {/* Date Filter Ribbon & Print Report */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-1.5 bg-surface p-1.5 rounded-2xl border border-border-light shadow-sm">
            <button
              onClick={() => setPreset(0)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-text-muted hover:text-text-main hover:bg-bg-main transition-colors"
            >
              Today
            </button>
            <button
              onClick={() => setPreset(7)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-text-muted hover:text-text-main hover:bg-bg-main transition-colors"
            >
              7 Days
            </button>
            <button
              onClick={() => setPreset(30)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-text-muted hover:text-text-main hover:bg-bg-main transition-colors"
            >
              30 Days
            </button>
            <div className="h-4 w-px bg-border-light mx-1" />
            <div className="flex items-center gap-1.5 px-2">
              <Calendar size={14} className="text-text-muted" />
              <input
                type="date"
                value={dateRange.start_date}
                onChange={(e) => setDateRange(prev => ({ ...prev, start_date: e.target.value }))}
                className="bg-transparent text-xs font-semibold text-text-main outline-none cursor-pointer"
              />
              <span className="text-text-muted text-xs">→</span>
              <input
                type="date"
                value={dateRange.end_date}
                onChange={(e) => setDateRange(prev => ({ ...prev, end_date: e.target.value }))}
                className="bg-transparent text-xs font-semibold text-text-main outline-none cursor-pointer"
              />
            </div>
          </div>

          <button
            onClick={handlePrintA4}
            disabled={loading || !reportData}
            className="flex items-center gap-2 bg-brand-orange hover:bg-brand-orange-hover text-white px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all disabled:opacity-50"
          >
            <Printer size={16} /> Print A4 Report / PDF
          </button>
        </div>
      </div>

      {loading && <div className="text-brand-orange font-bold text-sm animate-pulse pl-1">Loading table order history...</div>}

      {reportData && !loading && (
        <>
          {/* Executive KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-brand-orange-light text-brand-orange flex items-center justify-center shadow-sm shrink-0">
                <DollarSign size={24} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Total Table Revenue</div>
                <div className="text-xl sm:text-2xl font-extrabold font-mono mt-0.5 text-brand-orange">
                  ${summary.total_revenue?.toFixed(2)} Nfk
                </div>
              </div>
            </div>

            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm shrink-0">
                <ShoppingBag size={24} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">{t('turnover_orders') || 'Orders Served'}</div>
                <div className="text-xl sm:text-2xl font-extrabold font-mono mt-0.5 text-text-main">
                  {summary.total_orders || 0} rounds
                </div>
              </div>
            </div>

            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm shrink-0">
                <TrendingUp size={24} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Avg Ticket Size</div>
                <div className="text-xl sm:text-2xl font-extrabold font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
                  ${summary.avg_ticket?.toFixed(2)} Nfk
                </div>
              </div>
            </div>

            <div className={`p-5 rounded-3xl border shadow-sm flex items-center gap-4 ${summary.void_count > 0 ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900' : 'bg-surface border-border-light'}`}>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm shrink-0 ${summary.void_count > 0 ? 'bg-rose-100 dark:bg-rose-900 text-rose-600 dark:text-rose-300' : 'bg-gray-100 dark:bg-stone-800 text-text-muted'}`}>
                <AlertTriangle size={24} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Voided Rounds</div>
                <div className={`text-xl sm:text-2xl font-extrabold font-mono mt-0.5 ${summary.void_count > 0 ? 'text-rose-500' : 'text-text-main'}`}>
                  {summary.void_count || 0} (${summary.void_amount?.toFixed(2)})
                </div>
              </div>
            </div>
          </div>

          {/* Two-Column Section: Top Items & Servers Breakdown vs Historical Orders Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Left Column: Popular Items at this Table & Staff Activity */}
            <div className="space-y-6">

              {/* Popular Items at Table */}
              <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
                <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                  <span className="font-bold text-text-main text-sm flex items-center gap-2">
                    <Utensils size={16} className="text-brand-orange" />
                    {t('top_items_at_table') || 'Popular Items at this Table'} ({topItems.length})
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[300px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider">
                        <th className="p-3">Item Description</th>
                        <th className="p-3 text-right">Qty</th>
                        <th className="p-3 text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-light font-mono">
                      {topItems.map((item, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                          <td className="p-3 font-bold font-sans text-text-main">{item.name}</td>
                          <td className="p-3 text-right font-bold text-text-main">{item.qty}</td>
                          <td className="p-3 text-right font-bold text-brand-orange">${item.revenue.toFixed(2)} Nfk</td>
                        </tr>
                      ))}
                      {topItems.length === 0 && (
                        <tr><td colSpan="3" className="p-6 text-center text-text-muted font-sans text-xs">No item sales recorded at this table in this range.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Staff Assigned Breakdown */}
              <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
                <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                  <span className="font-bold text-text-main text-sm flex items-center gap-2">
                    <Users size={16} className="text-brand-orange" />
                    {t('servers_at_table') || 'Staff Assigned'} ({serverActivity.length})
                  </span>
                </div>

                <div className="overflow-x-auto max-h-[240px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider">
                        <th className="p-3">Staff Member</th>
                        <th className="p-3 text-right">Orders Served</th>
                        <th className="p-3 text-right">Total Revenue</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-light font-mono">
                      {serverActivity.map((s, idx) => (
                        <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                          <td className="p-3 font-bold font-sans text-text-main">@{s.username}</td>
                          <td className="p-3 text-right text-text-main">{s.orders}</td>
                          <td className="p-3 text-right font-bold text-emerald-600 dark:text-emerald-400">${s.revenue.toFixed(2)} Nfk</td>
                        </tr>
                      ))}
                      {serverActivity.length === 0 && (
                        <tr><td colSpan="3" className="p-6 text-center text-text-muted font-sans text-xs">No server history recorded.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

            {/* Right Column: Historical Orders Ledger */}
            <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
              <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                <span className="font-bold text-text-main text-sm flex items-center gap-2">
                  <Clock size={16} className="text-brand-orange" />
                  Table Orders Audit Trail ({orders.length})
                </span>
                <span className="text-xs text-text-muted font-mono">{orders.length} Records</span>
              </div>

              <div className="overflow-y-auto flex-1 max-h-[570px] divide-y divide-border-light text-xs font-mono">
                {orders.map((o) => (
                  <div key={o.id} className={`p-4 transition-colors ${o.is_void ? 'bg-rose-50/40 dark:bg-rose-950/20' : 'hover:bg-gray-50/50 dark:hover:bg-stone-800/30'}`}>
                    <div className="flex justify-between items-start mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className={`font-bold text-sm font-sans ${o.is_void ? 'line-through text-rose-500' : 'text-text-main'}`}>
                          Order #{o.id}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-bg-main border border-border-light font-bold uppercase">
                          {o.payment_method}
                        </span>
                        {o.is_void && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-900 dark:text-rose-200">
                            VOIDED
                          </span>
                        )}
                      </div>

                      <span className={`font-extrabold text-sm ${o.is_void ? 'line-through text-rose-500' : 'text-brand-orange'}`}>
                        ${o.total.toFixed(2)} Nfk
                      </span>
                    </div>

                    <div className="text-[11px] text-text-muted mb-2">
                      {new Date(o.created_at).toLocaleString()} • Server: <strong>@{o.server_username}</strong>
                    </div>

                    {o.is_void && o.void_reason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 font-sans italic mb-2">
                        Reason: {o.void_reason}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border-light/60">
                      {o.items?.map((it, idx) => (
                        <span key={idx} className="text-[11px] px-2 py-0.5 rounded-md bg-bg-main text-text-main border border-border-light font-sans">
                          <strong>{it.qty}x</strong> {it.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}

                {orders.length === 0 && (
                  <div className="p-12 text-center text-text-muted font-sans text-xs">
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