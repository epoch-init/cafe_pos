import { useState, useEffect } from 'react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area
} from 'recharts';
import { Calendar, DollarSign, ShoppingBag, Ban, Printer, FileText, Wine, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';

export default function Reports() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [loading, setLoading] = useState(false);
  const { user } = useAuthStore();

  // Date Range State
  const [dateRange, setDateRange] = useState({
    start_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  // Data States
  const [dashboardData, setDashboardData] = useState({ summary: {}, trend: [], top_products: [], hourly: [] });
  const [shifts, setShifts] = useState([]);
  const [selectedShift, setSelectedShift] = useState('');
  const [zReportData, setZReportData] = useState(null);
  const [bottleData, setBottleData] = useState([]);
  const [staffData, setStaffData] = useState([]);

  useEffect(() => {
    if (activeTab === 'dashboard') fetchDashboard();
    if (activeTab === 'zreports') fetchShifts();
    if (activeTab === 'bottles') fetchBottleEquivalents();
    if (activeTab === 'staff') fetchStaffPerformance();
  }, [activeTab, dateRange]);

  useEffect(() => {
    if (activeTab === 'zreports' && selectedShift) fetchZReport(selectedShift);
  }, [selectedShift]);

  // --- API FETCHERS ---
  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await api.get('reports/dashboard/', { params: dateRange });
      setDashboardData(res.data);
    } catch (e) { toast.error('Error loading dashboard'); }
    setLoading(false);
  };

  const fetchShifts = async () => {
    try {
      const res = await api.get('accounting-days/');
      setShifts(res.data);
      if (res.data.length > 0 && !selectedShift) setSelectedShift(res.data[0].id);
    } catch (e) { }
  };

  const fetchZReport = async (shiftId) => {
    setLoading(true);
    try {
      const res = await api.get(`reports/z-report/${shiftId}/`);
      setZReportData(res.data);
    } catch (e) { toast.error('Error loading Z-Report'); }
    setLoading(false);
  };

  const fetchBottleEquivalents = async () => {
    setLoading(true);
    try {
      const res = await api.get('reports/bottle-equivalent/', { params: dateRange });
      setBottleData(res.data);
    } catch (e) { toast.error('Error loading bottle equivalents'); }
    setLoading(false);
  };

  const fetchStaffPerformance = async () => {
    setLoading(true);
    try {
      const res = await api.get('reports/staff-performance/', { params: dateRange });
      setStaffData(res.data);
    } catch (e) { toast.error('Error loading staff performance'); }
    setLoading(false);
  };

  // --- UI COMPONENTS ---
  const StatCard = ({ title, value, icon: Icon, colorClass, prefix = '' }) => (
    <div className="bg-surface p-6 rounded-2xl border border-border-light shadow-sm flex items-center gap-5">
      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md ${colorClass}`}>
        <Icon size={24} />
      </div>
      <div>
        <div className="text-text-muted text-sm font-semibold mb-1">{title}</div>
        <div className="text-text-main text-2xl font-bold">{prefix}{value}</div>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full space-y-6 pb-8">

      {/* Header & Tabs */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main">Reporting & Analytics</h1>
          <p className="text-text-muted text-sm">Actionable insights and financial compliance</p>
        </div>

        <div className="flex bg-surface p-1 rounded-xl border border-border-light shadow-sm w-full md:w-auto overflow-x-auto hide-scrollbar">
          {[
            { id: 'dashboard', icon: FileText, label: 'Dashboard' },
            { id: 'zreports', icon: Printer, label: 'Z-Reports' },
            { id: 'bottles', icon: Wine, label: 'Pour Costs' },
            { id: 'staff', icon: Users, label: 'Staff' }
          ].map(tab => (
            <button
              key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`flex-1 md:w-32 py-2 px-3 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${activeTab === tab.id ? 'bg-brand-orange text-white shadow-sm' : 'text-text-muted hover:text-text-main'}`}
            >
              <tab.icon size={16} /> <span className="hidden sm:inline">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Date Filters (Hidden on Z-Report Tab) */}
      {activeTab !== 'zreports' && (
        <div className="flex flex-wrap items-center gap-3 bg-surface p-2 rounded-xl border border-border-light shadow-sm w-max shrink-0">
          <div className="flex items-center gap-2 px-2">
            <Calendar size={18} className="text-text-muted" />
            <input type="date" value={dateRange.start_date} onChange={(e) => setDateRange(prev => ({ ...prev, start_date: e.target.value }))} className="bg-transparent outline-none text-sm font-semibold text-text-main cursor-pointer" />
            <span className="text-text-muted font-bold">→</span>
            <input type="date" value={dateRange.end_date} onChange={(e) => setDateRange(prev => ({ ...prev, end_date: e.target.value }))} className="bg-transparent outline-none text-sm font-semibold text-text-main cursor-pointer" />
          </div>
        </div>
      )}

      {loading && <div className="text-brand-orange font-bold animate-pulse">Loading data...</div>}

      {/* --- TAB 1: DASHBOARD --- */}
      {activeTab === 'dashboard' && !loading && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 shrink-0">
            <StatCard title="Net Revenue" value={dashboardData.summary.revenue?.toLocaleString(undefined, { minimumFractionDigits: 2 })} icon={DollarSign} colorClass="bg-brand-orange" prefix="$" />
            <StatCard title="Total Orders" value={dashboardData.summary.orders} icon={ShoppingBag} colorClass="bg-blue-500" />
            <StatCard title="Loss Prevention (Voids)" value={dashboardData.summary.voided?.toLocaleString(undefined, { minimumFractionDigits: 2 })} icon={Ban} colorClass="bg-red-500" prefix="$" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-[400px]">
            {/* Revenue Area Chart */}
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

            {/* Busiest Hours Bar Chart */}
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

      {/* --- TAB 2: Z-REPORTS --- */}
      {activeTab === 'zreports' && (
        <div className="flex flex-col md:flex-row gap-6 h-full min-h-[500px]">
          {/* Shift Selector */}
          <div className="w-full md:w-1/3 bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex flex-col">
            <h3 className="p-4 font-bold border-b border-border-light bg-gray-50">Select Shift</h3>
            <div className="flex-1 overflow-y-auto p-2 space-y-2">
              {shifts.map(shift => (
                <button
                  key={shift.id} onClick={() => setSelectedShift(shift.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all ${selectedShift === shift.id ? 'bg-brand-orange-light border-brand-orange shadow-sm' : 'bg-bg-main border-transparent hover:border-border-light'}`}
                >
                  <div className="font-bold flex justify-between">
                    <span>Shift #{shift.id}</span>
                    {shift.active_status && <span className="text-xs text-green-600 bg-green-100 px-2 py-0.5 rounded-full">ACTIVE</span>}
                  </div>
                  <div className="text-xs text-text-muted mt-1">{new Date(shift.datetime_opened).toLocaleDateString()}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Z-Report Visualizer */}
          <div className="w-full md:w-2/3 bg-surface border border-border-light rounded-2xl shadow-sm p-6 relative">
            {!loading && zReportData ? (
              <>
                <button onClick={() => window.print()} className="absolute top-6 right-6 bg-brand-orange text-white px-4 py-2 rounded-xl font-bold hover:bg-brand-orange-hover shadow-md flex items-center gap-2 print:hidden">
                  <Printer size={18} /> Print Z-Report
                </button>

                <div className="max-w-md mx-auto font-mono text-sm leading-relaxed" id="thermal-preview">
                  <div className="text-center border-b-2 border-dashed border-gray-300 pb-4 mb-4">
                    <h2 className="text-2xl font-bold tracking-widest mb-1">BAR LODI</h2>
                    <p className="font-bold uppercase tracking-widest">Z-Report Snapshot</p>
                  </div>

                  <div className="mb-4">
                    <p>Shift ID: #{zReportData.shift_id}</p>
                    <p>Opened: {new Date(zReportData.opened_at).toLocaleString()}</p>
                    <p>Closed: {zReportData.closed_at ? new Date(zReportData.closed_at).toLocaleString() : 'STILL OPEN'}</p>
                    <p>Printed By: {user?.username}</p>
                  </div>

                  <div className="border-t-2 border-b-2 border-dashed border-gray-300 py-3 mb-4 space-y-1">
                    <div className="flex justify-between"><span>Gross Sales:</span><span>${zReportData.financials.gross_sales.toFixed(2)}</span></div>
                    <div className="flex justify-between text-red-500"><span>Voids/Comps:</span><span>-${zReportData.financials.voids.toFixed(2)}</span></div>
                    <div className="flex justify-between font-bold"><span>Net Sales:</span><span>${zReportData.financials.net_sales.toFixed(2)}</span></div>
                    <div className="flex justify-between text-blue-500 mt-2"><span>Cash Expenses:</span><span>-${zReportData.financials.expenses.toFixed(2)}</span></div>
                  </div>

                  <div className="flex justify-between font-bold text-lg p-2 bg-gray-100 rounded mb-4">
                    <span>EXPECTED DRAWER:</span>
                    <span>${zReportData.financials.expected_drawer.toFixed(2)}</span>
                  </div>

                  <p className="font-bold text-center mb-2 uppercase">-- Category Breakdown --</p>
                  {zReportData.category_breakdown.map((cat, i) => (
                    <div key={i} className="flex justify-between"><span>{cat.name}</span><span>${cat.revenue.toFixed(2)}</span></div>
                  ))}

                  <p className="text-center text-xs mt-8 mb-4">*** END OF REPORT ***</p>
                </div>
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-text-muted">Select a shift to view Z-Report</div>
            )}
          </div>
        </div>
      )}

      {/* --- TAB 3: BOTTLE EQUIVALENT --- */}
      {activeTab === 'bottles' && !loading && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="p-4 bg-gray-50 border-b border-border-light">
            <h3 className="font-bold text-text-main">Theoretical Pour Cost & Consumption</h3>
            <p className="text-xs text-text-muted">Fractional shot sales converted back to full bottles for inventory auditing.</p>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase">
                  <th className="p-4">Product Name</th>
                  <th className="p-4 text-right">Revenue Generated</th>
                  <th className="p-4 text-right">Bottles Consumed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {bottleData.map((b, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="p-4 font-bold">{b.product}</td>
                    <td className="p-4 text-right text-brand-orange font-bold">${b.revenue.toFixed(2)}</td>
                    <td className="p-4 text-right font-bold text-blue-600 bg-blue-50/30">
                      {b.bottles_consumed.toFixed(2)} <span className="text-xs font-normal text-text-muted">units</span>
                    </td>
                  </tr>
                ))}
                {bottleData.length === 0 && <tr><td colSpan="3" className="p-8 text-center text-text-muted">No consumption data for this period.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* --- TAB 4: STAFF PERFORMANCE --- */}
      {activeTab === 'staff' && !loading && (
        <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase">
                  <th className="p-4">Staff Member</th>
                  <th className="p-4 text-right">Total Orders</th>
                  <th className="p-4 text-right">Avg Ticket Size</th>
                  <th className="p-4 text-right text-red-500">Voids Issued</th>
                  <th className="p-4 text-right">Net Revenue Generated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-light">
                {staffData.map((s, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    <td className="p-4 font-bold flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-brand-orange-light text-brand-orange flex items-center justify-center text-xs font-bold uppercase">{s.username.charAt(0)}</div>
                      {s.username}
                    </td>
                    <td className="p-4 text-right font-medium">{s.orders}</td>
                    <td className="p-4 text-right font-medium">${s.avg_ticket.toFixed(2)}</td>
                    <td className="p-4 text-right">
                      {s.void_count > 0 ? (
                        <div className="inline-flex flex-col items-end">
                          <span className="text-red-500 font-bold">{s.void_count} voids</span>
                          <span className="text-xs text-text-muted">(${s.void_amount.toFixed(2)})</span>
                        </div>
                      ) : (
                        <span className="text-green-500 text-sm font-bold bg-green-50 px-2 py-1 rounded">Clean</span>
                      )}
                    </td>
                    <td className="p-4 text-right text-brand-orange font-bold text-lg">${s.revenue.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Hiden Print Portal for Thermal Printer */}
      <div id="print-root" className="hidden">
        {activeTab === 'zreports' && zReportData && (
          <div style={{ fontFamily: 'monospace', fontSize: '12px', width: '100%', maxWidth: '300px', margin: '0 auto', textAlign: 'center' }}>
            <h2 style={{ fontSize: '18px', margin: '0 0 5px 0' }}>BAR LODI</h2>
            <p style={{ margin: '0 0 10px 0' }}>Z-REPORT #{zReportData.shift_id}</p>
            <p style={{ margin: '0 0 5px 0', fontSize: '10px' }}>Opened: {new Date(zReportData.opened_at).toLocaleString()}</p>
            <p style={{ margin: '0 0 10px 0', fontSize: '10px' }}>Printed By: {user?.username}</p>

            <div style={{ borderTop: '1px dashed black', borderBottom: '1px dashed black', padding: '5px 0', margin: '10px 0', textAlign: 'left' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Gross:</span><span>${zReportData.financials.gross_sales.toFixed(2)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Voids:</span><span>-${zReportData.financials.voids.toFixed(2)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold' }}><span>Net:</span><span>${zReportData.financials.net_sales.toFixed(2)}</span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Expns:</span><span>-${zReportData.financials.expenses.toFixed(2)}</span></div>
            </div>

            <h3 style={{ fontSize: '14px', margin: '10px 0' }}>DRAWER: ${zReportData.financials.expected_drawer.toFixed(2)}</h3>

            <p style={{ borderTop: '1px dashed black', paddingTop: '5px', marginTop: '10px', fontSize: '10px' }}>*** END OF REPORT ***</p>
          </div>
        )}
      </div>

    </div>
  );
}