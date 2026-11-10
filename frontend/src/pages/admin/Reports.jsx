import { useState, useEffect } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Calendar, DollarSign, ShoppingBag, Ban, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';

export default function Reports() {
  const [data, setData] = useState({ summary: {}, trend: [], top_products: [] });
  const [loading, setLoading] = useState(true);

  // Default to the last 30 days
  const [dateRange, setDateRange] = useState({
    start_date: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
    end_date: new Date().toISOString().split('T')[0]
  });

  useEffect(() => {
    fetchReportData();
  }, [dateRange]);

  const fetchReportData = async () => {
    setLoading(true);
    try {
      const res = await api.get('reports/dashboard/', { params: dateRange });
      setData(res.data);
    } catch (error) {
      toast.error('Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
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

      {/* Header & Filters */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-text-main">Analytics & Reports</h1>
          <p className="text-text-muted text-sm">Visualize your business performance</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-surface p-2 rounded-xl border border-border-light shadow-sm">
          <div className="flex items-center gap-2 px-2">
            <Calendar size={18} className="text-text-muted" />
            <input
              type="date"
              value={dateRange.start_date}
              onChange={(e) => setDateRange(prev => ({ ...prev, start_date: e.target.value }))}
              className="bg-transparent outline-none text-sm font-semibold text-text-main"
            />
            <span className="text-text-muted">to</span>
            <input
              type="date"
              value={dateRange.end_date}
              onChange={(e) => setDateRange(prev => ({ ...prev, end_date: e.target.value }))}
              className="bg-transparent outline-none text-sm font-semibold text-text-main"
            />
          </div>
          <button onClick={handlePrint} className="bg-gray-100 hover:bg-gray-200 text-text-main p-2 rounded-lg transition-colors print:hidden">
            <Printer size={18} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex-1 flex items-center justify-center text-brand-orange font-bold text-xl animate-pulse">
          Crunching numbers...
        </div>
      ) : (
        <>
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-6 shrink-0">
            <StatCard
              title="Net Revenue"
              value={data.summary.revenue?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              icon={DollarSign}
              colorClass="bg-brand-orange"
              prefix="$"
            />
            <StatCard
              title="Total Orders"
              value={data.summary.orders}
              icon={ShoppingBag}
              colorClass="bg-blue-500"
            />
            <StatCard
              title="Voided Sales"
              value={data.summary.voided?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              icon={Ban}
              colorClass="bg-red-500"
              prefix="$"
            />
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-[400px]">

            {/* Revenue Trend Chart */}
            <div className="bg-surface p-6 rounded-2xl border border-border-light shadow-sm flex flex-col h-[400px]">
              <h3 className="text-lg font-bold text-text-main mb-6">Revenue Trend</h3>
              <div className="flex-1 w-full min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.trend} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                    <XAxis dataKey="date" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `$${val}`} />
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                      formatter={(value) => [`$${value}`, 'Revenue']}
                    />
                    <Line type="monotone" dataKey="revenue" stroke="#f97316" strokeWidth={3} dot={{ r: 4, fill: '#f97316', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Products Chart */}
            <div className="bg-surface p-6 rounded-2xl border border-border-light shadow-sm flex flex-col h-[400px]">
              <h3 className="text-lg font-bold text-text-main mb-6">Top Products (Qty Sold)</h3>
              <div className="flex-1 w-full min-h-0">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.top_products} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" horizontal={true} vertical={false} />
                    <XAxis type="number" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis dataKey="name" type="category" stroke="#9ca3af" fontSize={12} tickLine={false} axisLine={false} width={100} />
                    <Tooltip
                      cursor={{ fill: '#f3f4f6' }}
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    />
                    <Bar dataKey="qty" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>
        </>
      )}
    </div>
  );
}