import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft, Calendar, DollarSign, Package, ShoppingBag,
  TrendingUp, AlertTriangle, Printer, Layers, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useVenueStore from '../../store/venueStore';
import { printReport, generateUniqueFileName } from '../../lib/printUtils';
import { generateProductAuditA4Html } from '../../lib/receiptTemplate';

export default function ProductDetailReport() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';

  const isTigrinya = i18n.language === 'ti';

  const [dateRange, setDateRange] = useState({
    start_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchReport();
  }, [id, dateRange]);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const res = await api.get(`products/${id}/sales_report/`, { params: dateRange });
      setReportData(res.data);
    } catch (error) {
      toast.error('Failed to load product sales report.');
    } finally {
      setLoading(false);
    }
  };

  // Prints the Product Sales & Inventory Audit as a clean A4 executive document
  const handlePrintA4 = () => {
    if (!reportData) return;
    const a4Html = generateProductAuditA4Html({
      venueName,
      reportData,
      dateRange
    });
    const prodName = reportData.product.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = generateUniqueFileName(`Product_Audit_${prodName}_${dateRange.start_date}_to_${dateRange.end_date}`);
    printReport(fileName, a4Html);
  };

  const setPreset = (days) => {
    const end = new Date().toISOString().split('T')[0];
    const start = new Date(new Date().setDate(new Date().getDate() - days)).toISOString().split('T')[0];
    setDateRange({ start_date: start, end_date: end });
  };

  const product = reportData?.product;
  const summary = reportData?.summary || {};
  const variants = reportData?.variant_breakdown || [];
  const sales = reportData?.recent_sales || [];

  const displayName = product ? ((isTigrinya && product.name_ti) ? product.name_ti : product.name) : '';

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full space-y-6 pb-8">

      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/admin/products')}
            className="p-2.5 rounded-2xl bg-surface border border-border-light text-text-muted hover:text-text-main hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors shadow-sm"
            title="Back to Products"
          >
            <ArrowLeft size={20} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-text-main">{displayName || 'Product Sales Report'}</h1>
              {product?.name_ti && (
                <span className="text-xs text-text-muted">({isTigrinya ? product.name : product.name_ti})</span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              {product?.category_name || 'General'} • {product?.kitchen_name || 'Main Station'} • Base: ${product?.price?.toFixed(2)} Nfk
            </p>
          </div>
        </div>

        {/* Controls: Date Range & Print */}
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-2 bg-surface p-1.5 rounded-2xl border border-border-light shadow-sm">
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
            <Printer size={16} /> Print A4 Report / Save PDF
          </button>
        </div>
      </div>

      {loading && <div className="text-brand-orange font-bold text-sm animate-pulse pl-1">Analyzing sales and inventory data...</div>}

      {reportData && !loading && (
        <>
          {/* KPI Cards: Inventory Left + Sales Volume */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

            {/* Inventory Left */}
            <div className={`p-5 rounded-3xl border shadow-sm flex items-center gap-4 ${product?.is_low_stock
                ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900'
                : 'bg-surface border-border-light'
              }`}>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm shrink-0 ${product?.is_low_stock
                  ? 'bg-rose-100 dark:bg-rose-900 text-rose-600 dark:text-rose-300'
                  : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                }`}>
                {product?.is_low_stock ? <AlertTriangle size={24} /> : <Package size={24} />}
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Inventory Left</div>
                <div className="text-xl sm:text-2xl font-extrabold font-mono mt-0.5 text-text-main">
                  {summary.current_stock?.toFixed(2)} <span className="text-xs font-normal text-text-muted">units</span>
                </div>
                {product?.is_low_stock && (
                  <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                    ⚠️ Low Stock (Min: {product.low_stock_threshold})
                  </span>
                )}
              </div>
            </div>

            {/* Total Quantity Sold */}
            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm shrink-0">
                <ShoppingBag size={24} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Sold in Period</div>
                <div className="text-xl sm:text-2xl font-extrabold font-mono mt-0.5 text-text-main">
                  {summary.total_quantity_sold} <span className="text-xs font-normal text-text-muted">portions</span>
                </div>
                <span className="text-[10px] text-text-muted font-mono">{summary.orders_count} orders</span>
              </div>
            </div>

            {/* Total Revenue */}
            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-brand-orange-light text-brand-orange flex items-center justify-center shadow-sm shrink-0">
                <DollarSign size={24} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Revenue Generated</div>
                <div className="text-xl sm:text-2xl font-extrabold font-mono mt-0.5 text-brand-orange">
                  ${summary.total_revenue?.toFixed(2)} Nfk
                </div>
              </div>
            </div>

            {/* Estimated Profit */}
            <div className="bg-surface p-5 rounded-3xl border border-border-light shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-sm shrink-0">
                <TrendingUp size={24} />
              </div>
              <div>
                <div className="text-text-muted text-xs font-bold uppercase tracking-wider">Gross Profit</div>
                <div className="text-xl sm:text-2xl font-extrabold font-mono mt-0.5 text-emerald-600 dark:text-emerald-400">
                  ${summary.total_profit?.toFixed(2)} Nfk
                </div>
              </div>
            </div>

          </div>

          {/* Variants Breakdown & Sales Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

            {/* Portion Breakdown Table */}
            <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
              <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                <span className="font-bold text-text-main text-sm flex items-center gap-2">
                  <Layers size={16} className="text-brand-orange" /> Serving Portions Breakdown
                </span>
                <span className="text-xs text-text-muted font-mono">{variants.length} portions</span>
              </div>

              <div className="overflow-x-auto flex-1 max-h-[380px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider">
                      <th className="p-3.5">Portion Name</th>
                      <th className="p-3.5 text-right">Price</th>
                      <th className="p-3.5 text-right">Qty Sold</th>
                      <th className="p-3.5 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-light font-mono">
                    {variants.map((v, idx) => {
                      const vName = (isTigrinya && v.variant_name_ti) ? v.variant_name_ti : v.variant_name;
                      return (
                        <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                          <td className="p-3.5 font-bold font-sans text-text-main">{vName}</td>
                          <td className="p-3.5 text-right text-text-muted">${v.unit_price.toFixed(2)}</td>
                          <td className="p-3.5 text-right font-bold text-text-main">{v.quantity_sold}</td>
                          <td className="p-3.5 text-right font-bold text-brand-orange">${v.revenue.toFixed(2)} Nfk</td>
                        </tr>
                      );
                    })}
                    {variants.length === 0 && (
                      <tr>
                        <td colSpan="4" className="p-8 text-center text-text-muted font-sans text-xs">
                          No portion sales recorded for this date range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Orders Ledger */}
            <div className="bg-surface border border-border-light rounded-3xl shadow-sm flex flex-col overflow-hidden">
              <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
                <span className="font-bold text-text-main text-sm flex items-center gap-2">
                  <Clock size={16} className="text-brand-orange" /> Order Transactions
                </span>
                <span className="text-xs text-text-muted font-mono">{sales.length} records</span>
              </div>

              <div className="overflow-y-auto flex-1 max-h-[380px] divide-y divide-border-light text-xs font-mono">
                {sales.map((order, idx) => (
                  <div key={idx} className="p-3.5 hover:bg-gray-50/50 dark:hover:bg-stone-800/30 flex justify-between items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-text-main font-sans">Order #{order.sale_id}</span>
                        <span className="px-2 py-0.5 rounded-md bg-bg-main border border-border-light text-[10px] text-text-muted">
                          {order.destination}
                        </span>
                        <span className="text-[10px] text-brand-orange font-bold font-sans">({order.portion_name})</span>
                      </div>
                      <div className="text-[10px] text-text-muted mt-0.5">
                        {new Date(order.created_at).toLocaleDateString()} {new Date(order.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Server: @{order.server_username}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-bold text-text-main">{order.qty}x @${order.unit_price.toFixed(2)}</div>
                      <div className="font-extrabold text-brand-orange mt-0.5">${order.subtotal.toFixed(2)} Nfk</div>
                    </div>
                  </div>
                ))}

                {sales.length === 0 && (
                  <div className="p-8 text-center text-text-muted font-sans text-xs">
                    No order transactions recorded for this product in this range.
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