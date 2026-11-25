import { useState, useEffect } from 'react';
import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, BarChart, Bar
} from 'recharts';
import {
  Calendar, DollarSign, ShoppingBag, Ban, Printer, FileText,
  PackageCheck, Users, ChevronDown, CheckCircle, UserCheck, Layers, Utensils
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';
import useVenueStore from '../../store/venueStore';
import { printReceipt } from '../../lib/printUtils';

export default function Reports() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(false);
  const { user } = useAuthStore();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';

  const [dateRange, setDateRange] = useState({
    start_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  const [dashboardData, setDashboardData] = useState({ summary: {}, trend: [], top_products: [], hourly: [] });

  const [shifts, setShifts] = useState([]);
  const [selectedShiftId, setSelectedShiftId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [zReportData, setZReportData] = useState(null);

  const [bottleData, setBottleData] = useState([]);
  const [staffData, setStaffData] = useState([]);

  useEffect(() => {
    fetchShifts();
  }, []);

  useEffect(() => {
    if (activeTab === 'dashboard') fetchDashboard();
    if (activeTab === 'zreports' && selectedShiftId) fetchZReport(selectedShiftId, selectedUserId);
    if (activeTab === 'bottles') fetchBottleEquivalents();
    if (activeTab === 'staff') fetchStaffPerformance();
  }, [activeTab, dateRange, selectedShiftId, selectedUserId]);

  const fetchShifts = async () => {
    try {
      const res = await api.get('accounting-days/');
      setShifts(res.data);
      if (res.data.length > 0 && !selectedShiftId) {
        setSelectedShiftId(res.data[0].id);
      }
    } catch (e) {
      toast.error('Failed to load shifts');
    }
  };

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('reports/dashboard/', { params: dateRange });
      setDashboardData(res.data);
    } catch (e) {
      toast.error('Error loading dashboard');
    } finally {
      setLoading(false);
    }
  };

  const fetchZReport = async (shiftId, userId = null) => {
    setLoading(true);
    try {
      const params = userId ? { user_id: userId } : {};
      const res = await api.get(`reports/z-report/${shiftId}/`, { params });
      setZReportData(res.data);
    } catch (e) {
      toast.error('Error loading Z-Report');
    } finally {
      setLoading(false);
    }
  };

  const fetchBottleEquivalents = async () => {
    setLoading(true);
    try {
      const res = await api.get('reports/bottle-equivalent/', { params: dateRange });
      setBottleData(res.data);
    } catch (e) {
      toast.error('Error loading inventory portion usage');
    } finally {
      setLoading(false);
    }
  };

  const fetchStaffPerformance = async () => {
    setLoading(true);
    try {
      const res = await api.get('reports/staff-performance/', { params: dateRange });
      setStaffData(res.data);
    } catch (e) {
      toast.error('Error loading staff performance');
    } finally {
      setLoading(false);
    }
  };

  const handlePrintZReport = () => {
    const printableElement = document.getElementById('zreport-printable-content');
    if (printableElement && zReportData) {
      const scopeTag = zReportData.employee ? `Server_${zReportData.employee.username}` : 'Total_Venue';
      const fileName = `ZReport_Shift_${zReportData.shift_id}_${scopeTag}`;
      printReceipt(fileName, printableElement.innerHTML);
    }
  };

  const StatCard = ({ title, value, icon: Icon, colorClass, prefix = '' }) => (
    <div className="bg-surface p-6 rounded-2xl border border-border-light shadow-sm flex items-center gap-5">
      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md ${colorClass}`}>
        <Icon size={24} />
      </div>
      <div>
        <div className="text-text-muted text-sm font-semibold mb-1">{title}</div>
        <div className="text-text-main text-2xl md:text-3xl font-bold">{prefix}{value}</div>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full space-y-6 pb-8">

      {/* Top Header & Tab Navigation */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main">Reporting & Analytics</h1>
          <p className="text-text-muted text-sm">Financial compliance, employee accountability, and itemized sales</p>
        </div>

        <div className="flex bg-surface p-1 rounded-xl border border-border-light shadow-sm w-full md:w-auto overflow-x-auto hide-scrollbar">
          {[
            { id: 'dashboard', icon: FileText, label: 'Dashboard' },
            { id: 'zreports', icon: Printer, label: 'Z-Reports' },
            { id: 'bottles', icon: PackageCheck, label: 'Portion Usage' },
            { id: 'staff', icon: Users, label: 'Staff' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'zreports') setSelectedUserId(null);
              }}
              className={`flex-1 md:w-32 py-2 px-3 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${activeTab === tab.id ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'
                }`}
            >
              <tab.icon size={16} /> <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Controls Bar: Unified Shift Dropdown with Dates & Times */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-surface p-3 rounded-2xl border border-border-light shadow-sm shrink-0">

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold font-mono text-text-muted uppercase tracking-wider pl-1">
            Accounting Shift:
          </label>
          <div className="relative">
            <select
              value={selectedShiftId}
              onChange={(e) => {
                setSelectedShiftId(e.target.value);
                setSelectedUserId(null);
              }}
              className="appearance-none bg-bg-main border border-border-light rounded-xl pl-3.5 pr-9 py-2 font-bold text-sm text-text-main outline-none focus:border-brand-orange cursor-pointer"
            >
              {shifts.map(shift => {
                const openDate = new Date(shift.datetime_opened).toLocaleDateString([], { day: '2-digit', month: '2-digit' });
                const openTime = new Date(shift.datetime_opened).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const closeTime = shift.datetime_closed ? new Date(shift.datetime_closed).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
                const timeSpan = shift.datetime_closed ? `${openTime} - ${closeTime}` : `Started ${openTime}`;
                const statusBadge = shift.active_status ? '● ACTIVE' : '[CLOSED]';

                return (
                  <option key={shift.id} value={shift.id}>
                    Shift #{shift.id}: {shift.name} ({openDate}, {timeSpan}) {statusBadge}
                  </option>
                );
              })}
            </select>
            <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
          </div>
        </div>

        {activeTab !== 'zreports' && (
          <div className="flex items-center gap-2 bg-bg-main px-3 py-1.5 rounded-xl border border-border-light">
            <Calendar size={16} className="text-text-muted" />
            <input
              type="date"
              value={dateRange.start_date}
              onChange={(e) => setDateRange(prev => ({ ...prev, start_date: e.target.value }))}
              className="bg-transparent outline-none text-xs font-semibold text-text-main cursor-pointer"
            />
            <span className="text-text-muted font-bold text-xs">→</span>
            <input
              type="date"
              value={dateRange.end_date}
              onChange={(e) => setDateRange(prev => ({ ...prev, end_date: e.target.value }))}
              className="bg-transparent outline-none text-xs font-semibold text-text-main cursor-pointer"
            />
          </div>
        )}
      </div>

      {loading && <div className="text-brand-orange font-bold text-sm animate-pulse pl-1">Syncing analytics data...</div>}

      {/* ============================================================== */}
      {/* TAB 1: EXECUTIVE DASHBOARD */}
      {/* ============================================================== */}
      {activeTab === 'dashboard' && !loading && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 shrink-0">
            <StatCard title="Net Revenue" value={dashboardData.summary.revenue?.toLocaleString(undefined, { minimumFractionDigits: 2 })} icon={DollarSign} colorClass="bg-brand-orange" prefix="$" />
            <StatCard title="Total Orders" value={dashboardData.summary.orders} icon={ShoppingBag} colorClass="bg-blue-500" />
            <StatCard title="Loss Prevention (Voids)" value={dashboardData.summary.voided?.toLocaleString(undefined, { minimumFractionDigits: 2 })} icon={Ban} colorClass="bg-red-500" prefix="$" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-[400px]">
            <div className="bg-surface p-6 rounded-2xl border border-border-light shadow-sm flex flex-col h-[400px]">
              <h3 className="text-lg font-bold text-text-main mb-6">Revenue Trend</h3>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dashboardData.trend} margin={{ top: 5, right: 0, bottom: 5, left: -20 }}>
                  <defs>
                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f97316" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="date" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} tickFormatter={v => `$${v}`} />
                  <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }} />
                  <Area type="monotone" dataKey="revenue" stroke="#f97316" strokeWidth={3} fillOpacity={1} fill="url(#colorRev)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-surface p-6 rounded-2xl border border-border-light shadow-sm flex flex-col h-[400px]">
              <h3 className="text-lg font-bold text-text-main mb-6">Busiest Hours</h3>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboardData.hourly} margin={{ top: 5, right: 0, bottom: 5, left: -20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                  <XAxis dataKey="hour" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: '#f3f4f6' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' }} />
                  <Bar dataKey="orders" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}

      {/* ============================================================== */}
      {/* TAB 2: Z-REPORTS (TOTAL & PER-EMPLOYEE WITH ITEMS SOLD) */}
      {/* ============================================================== */}
      {activeTab === 'zreports' && (
        <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-[550px]">

          {/* Left Side: Employees & Scope Selector */}
          <aside className="w-full lg:w-72 bg-surface border border-border-light rounded-3xl shadow-sm overflow-hidden flex flex-col shrink-0">
            <div className="p-4 border-b border-border-light bg-gray-50/50 dark:bg-stone-800/40 flex items-center justify-between">
              <span className="font-bold text-text-main text-sm flex items-center gap-2">
                <Users size={16} className="text-brand-orange" /> Shift Personnel
              </span>
              <span className="text-[11px] font-mono text-text-muted">
                {zReportData?.employees?.length || 0} active
              </span>
            </div>

            <div className="p-2 space-y-1.5 flex-1 overflow-y-auto">
              <button
                onClick={() => setSelectedUserId(null)}
                className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between ${selectedUserId === null
                    ? 'bg-brand-orange text-white border-brand-orange shadow-md shadow-brand-orange/20 font-bold'
                    : 'bg-bg-main text-text-main border-transparent hover:border-border-light'
                  }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${selectedUserId === null ? 'bg-white/20' : 'bg-brand-orange-light text-brand-orange'}`}>
                    <Layers size={16} />
                  </div>
                  <div>
                    <div className="text-sm leading-tight">Total Shift</div>
                    <div className={`text-[10px] ${selectedUserId === null ? 'text-white/80' : 'text-text-muted'}`}>Venue Aggregate</div>
                  </div>
                </div>
                {selectedUserId === null && <CheckCircle size={16} />}
              </button>

              {zReportData?.employees?.map(emp => (
                <button
                  key={emp.id}
                  onClick={() => setSelectedUserId(emp.id)}
                  className={`w-full text-left p-3 rounded-2xl border transition-all flex items-center justify-between ${selectedUserId === emp.id
                      ? 'bg-brand-orange text-white border-brand-orange shadow-md shadow-brand-orange/20 font-bold'
                      : 'bg-bg-main text-text-main border-transparent hover:border-border-light'
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs uppercase shrink-0 ${selectedUserId === emp.id ? 'bg-white/20' : 'bg-brand-orange-light text-brand-orange'
                      }`}>
                      {emp.username.charAt(0)}
                    </div>
                    <div className="truncate">
                      <div className="text-sm truncate leading-tight">@{emp.username}</div>
                      <div className={`text-[10px] capitalize ${selectedUserId === emp.id ? 'text-white/80' : 'text-text-muted'}`}>
                        {emp.role} • {emp.orders_count} orders
                      </div>
                    </div>
                  </div>

                  <span className={`text-xs font-mono font-bold shrink-0 ml-2 ${selectedUserId === emp.id ? 'text-white' : 'text-brand-orange'}`}>
                    ${emp.total_sales.toFixed(2)}
                  </span>
                </button>
              ))}

              {zReportData?.employees?.length === 0 && (
                <div className="p-6 text-center text-xs text-text-muted font-mono">
                  No staff activity recorded in this shift.
                </div>
              )}
            </div>
          </aside>

          {/* Right Side: Z-Report Viewer with Itemized Sales */}
          <div className="flex-1 bg-surface border border-border-light rounded-3xl shadow-sm p-6 flex flex-col space-y-6 overflow-hidden">
            {!loading && zReportData ? (
              <>
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-border-light">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <h2 className="text-xl font-bold text-text-main">
                        Z-Report: Shift #{zReportData.shift_id} ({zReportData.shift_name})
                      </h2>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${zReportData.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-stone-200 text-stone-700'
                        }`}>
                        {zReportData.is_active ? 'Active' : 'Closed'}
                      </span>
                    </div>

                    <div className="text-xs text-text-muted font-mono flex items-center gap-2 flex-wrap">
                      <span>Opened: {new Date(zReportData.opened_at).toLocaleString()}</span>
                      <span>•</span>
                      <span>Scope: <strong className="text-brand-orange">{zReportData.employee ? `@${zReportData.employee.username} (${zReportData.employee.role})` : 'Total Venue Shift'}</strong></span>
                    </div>
                  </div>

                  <button
                    onClick={handlePrintZReport}
                    className="bg-brand-orange hover:bg-brand-orange-hover text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-md shadow-brand-orange/20 flex items-center gap-2 active:scale-95 transition-all print:hidden"
                  >
                    <Printer size={16} /> Print / Save as PDF
                  </button>
                </div>

                {/* Financial Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-4 bg-bg-main rounded-2xl border border-border-light">
                    <span className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Gross Sales</span>
                    <span className="text-lg font-extrabold text-text-main">${zReportData.financials.gross_sales.toFixed(2)}</span>
                  </div>
                  <div className="p-4 bg-bg-main rounded-2xl border border-border-light">
                    <span className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Comps & Voids</span>
                    <span className="text-lg font-extrabold text-rose-500">-${zReportData.financials.voids.toFixed(2)}</span>
                  </div>
                  <div className="p-4 bg-bg-main rounded-2xl border border-border-light">
                    <span className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Net Sales</span>
                    <span className="text-lg font-extrabold text-emerald-600">${zReportData.financials.net_sales.toFixed(2)}</span>
                  </div>
                  <div className="p-4 bg-brand-orange-light/30 border border-brand-orange/30 rounded-2xl">
                    <span className="text-xs font-bold text-brand-orange uppercase tracking-wider block mb-1">Expected Cash</span>
                    <span className="text-lg font-extrabold text-brand-orange">${zReportData.financials.expected_drawer.toFixed(2)}</span>
                  </div>
                </div>

                {/* Items Sold Breakdown Table */}
                <div className="flex flex-col flex-1 border border-border-light rounded-2xl overflow-hidden">
                  <div className="p-3.5 bg-gray-50/70 dark:bg-stone-800/40 border-b border-border-light flex items-center justify-between">
                    <span className="text-xs font-bold text-text-main flex items-center gap-2 uppercase tracking-wider font-mono">
                      <Utensils size={14} className="text-brand-orange" />
                      Items Sold Breakdown ({zReportData.items_sold?.length || 0} unique items)
                    </span>
                    <span className="text-[11px] text-text-muted font-mono">Completed rounds</span>
                  </div>

                  <div className="overflow-x-auto max-h-[300px]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-bg-main border-b border-border-light text-text-muted uppercase font-mono tracking-wider">
                          <th className="p-3 font-semibold">Item Name</th>
                          <th className="p-3 font-semibold text-right">Unit Price</th>
                          <th className="p-3 font-semibold text-right">Qty Sold</th>
                          <th className="p-3 font-semibold text-right">Total (Nfk)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-light font-mono">
                        {zReportData.items_sold?.map((item, idx) => (
                          <tr key={idx} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                            <td className="p-3 font-bold font-sans text-text-main">{item.name}</td>
                            <td className="p-3 text-right text-text-muted">${item.unit_price.toFixed(2)}</td>
                            <td className="p-3 text-right font-bold text-text-main">{item.quantity}</td>
                            <td className="p-3 text-right font-bold text-brand-orange">${item.total_price.toFixed(2)}</td>
                          </tr>
                        ))}
                        {zReportData.items_sold?.length === 0 && (
                          <tr><td colSpan="4" className="p-6 text-center text-text-muted font-sans">No items sold under this selection.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Hidden container for Z-report Print/PDF rendering */}
                <div id="zreport-printable-content" className="hidden">
                  <div style={{ fontFamily: 'monospace', fontSize: '11px', width: '100%', maxWidth: '300px', margin: '0 auto', textAlign: 'center' }}>
                    <h2 style={{ fontSize: '16px', margin: '0 0 4px 0', fontWeight: 'bold' }}>{venueName.toUpperCase()}</h2>
                    <p style={{ margin: '0 0 6px 0', fontSize: '11px', fontWeight: 'bold' }}>
                      Z-REPORT #{zReportData.shift_id} ({zReportData.shift_name})
                    </p>
                    <p style={{ margin: '0 0 2px 0', fontSize: '10px' }}>
                      Scope: {zReportData.employee ? `@${zReportData.employee.username}` : 'TOTAL VENUE'}
                    </p>
                    <p style={{ margin: '0 0 6px 0', fontSize: '10px' }}>
                      Opened: {new Date(zReportData.opened_at).toLocaleString()}
                    </p>

                    <div style={{ borderTop: '1px dashed black', borderBottom: '1px dashed black', padding: '6px 0', margin: '8px 0', textAlign: 'left' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Gross Sales:</span><span>${zReportData.financials.gross_sales.toFixed(2)}</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Voids/Comps:</span><span>-${zReportData.financials.voids.toFixed(2)}</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}><span>Net Sales:</span><span>${zReportData.financials.net_sales.toFixed(2)}</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Expenses:</span><span>-${zReportData.financials.expenses.toFixed(2)}</span></div>
                    </div>

                    <h3 style={{ fontSize: '13px', margin: '6px 0', fontWeight: 'bold' }}>
                      DRAWER TOTAL: ${zReportData.financials.expected_drawer.toFixed(2)}
                    </h3>

                    <div style={{ borderTop: '1px dashed black', paddingTop: '6px', marginTop: '8px', textAlign: 'left' }}>
                      <p style={{ fontWeight: 'bold', textAlign: 'center', margin: '0 0 4px 0', textTransform: 'uppercase' }}>-- Items Sold --</p>
                      {zReportData.items_sold?.map((item, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginBottom: '2px' }}>
                          <span>{item.quantity}x {item.name}</span>
                          <span>${item.total_price.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>

                    <p style={{ borderTop: '1px dashed black', paddingTop: '6px', marginTop: '10px', fontSize: '10px' }}>
                      *** END OF Z-REPORT ***
                    </p>
                  </div>
                </div>

              </>
            ) : (
              <div className="h-full flex items-center justify-center text-text-muted text-sm font-mono">
                Select a shift and employee to inspect the Z-Report.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: THEORETICAL PORTION USAGE */}
      {/* ============================================================== */}
      {activeTab === 'bottles' && !loading && (
        <div className="bg-surface border border-border-light rounded-3xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="p-4 bg-gray-50/60 dark:bg-stone-800/40 border-b border-border-light">
            <h3 className="font-bold text-text-main text-sm">Theoretical Portion & Stock Consumption</h3>
            <p className="text-xs text-text-muted">Fractional portion sales converted back to whole base inventory units for audits.</p>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase font-mono">
                  <th className="p-4">Item Name</th>
                  <th className="p-4 text-right">Revenue Generated</th>
                  <th className="p-4 text-right">Units Consumed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light text-sm">
                {bottleData.map((b, i) => (
                  <tr key={i} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                    <td className="p-4 font-bold text-text-main">{b.product}</td>
                    <td className="p-4 text-right text-brand-orange font-bold font-mono">${b.revenue.toFixed(2)}</td>
                    <td className="p-4 text-right font-bold font-mono text-blue-600 bg-blue-50/30">
                      {b.bottles_consumed.toFixed(2)} <span className="text-xs font-normal text-text-muted font-sans">units</span>
                    </td>
                  </tr>
                ))}
                {bottleData.length === 0 && (
                  <tr><td colSpan="3" className="p-8 text-center text-text-muted font-mono">No consumption data for this period.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: STAFF PERFORMANCE */}
      {/* ============================================================== */}
      {activeTab === 'staff' && !loading && (
        <div className="bg-surface border border-border-light rounded-3xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-xs uppercase font-mono">
                  <th className="p-4">Staff Member</th>
                  <th className="p-4 text-right">Total Orders</th>
                  <th className="p-4 text-right">Avg Ticket Size</th>
                  <th className="p-4 text-right text-rose-500">Voids Issued</th>
                  <th className="p-4 text-right">Net Revenue Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light text-sm">
                {staffData.map((s, i) => (
                  <tr key={i} className="hover:bg-gray-50/50 dark:hover:bg-stone-800/30">
                    <td className="p-4 font-bold text-text-main flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-brand-orange-light text-brand-orange flex items-center justify-center text-xs font-bold uppercase">
                        {s.username.charAt(0)}
                      </div>
                      @{s.username}
                    </td>
                    <td className="p-4 text-right font-mono">{s.orders}</td>
                    <td className="p-4 text-right font-mono">${s.avg_ticket.toFixed(2)}</td>
                    <td className="p-4 text-right font-mono">
                      {s.void_count > 0 ? (
                        <span className="text-rose-500 font-bold">{s.void_count} (${s.void_amount.toFixed(2)})</span>
                      ) : (
                        <span className="text-emerald-500 text-xs font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded">Clean</span>
                      )}
                    </td>
                    <td className="p-4 text-right text-brand-orange font-bold font-mono text-base">${s.revenue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  );
}