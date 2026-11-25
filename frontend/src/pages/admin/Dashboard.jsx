import { useState, useEffect } from 'react';
import { TrendingUp, Users, Package, Clock } from 'lucide-react';
import api from '../../lib/axios';
import useVenueStore from '../../store/venueStore';

export default function Dashboard() {
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';
  const [stats, setStats] = useState({
    products: 0,
    categories: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [prodRes, catRes] = await Promise.all([
          api.get('products/'),
          api.get('categories/')
        ]);
        setStats({
          products: prodRes.data.length,
          categories: catRes.data.length,
        });
      } catch (error) {
        console.error("Error fetching stats", error);
      }
    };
    fetchStats();
  }, []);

  const StatCard = ({ icon: Icon, title, value, colorClass }) => (
    <div className="bg-surface p-6 rounded-2xl border border-border-light shadow-sm flex items-center gap-5 hover:-translate-y-1 transition-transform">
      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white shadow-md ${colorClass}`}>
        <Icon size={24} />
      </div>
      <div>
        <div className="text-text-muted text-sm font-semibold mb-1">{title}</div>
        <div className="text-text-main text-2xl md:text-3xl font-bold">{value}</div>
      </div>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-text-main">Welcome to {venueName} Admin</h1>
        <p className="text-text-muted mt-1">Here is what's happening today.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard
          icon={TrendingUp}
          title="Today's Sales"
          value="0.00 Nfk"
          colorClass="bg-brand-orange"
        />
        <StatCard
          icon={Package}
          title="Total Products"
          value={stats.products}
          colorClass="bg-blue-500"
        />
        <StatCard
          icon={Users}
          title="Active Employees"
          value="0"
          colorClass="bg-green-500"
        />
        <StatCard
          icon={Clock}
          title="Active Shift"
          value="Closed"
          colorClass="bg-red-500"
        />
      </div>

      <div className="bg-surface p-6 md:p-8 rounded-2xl border border-border-light shadow-sm">
        <h2 className="text-xl font-bold text-text-main mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-4">
          <button className="px-6 py-3 bg-brand-orange-light text-brand-orange font-bold rounded-xl hover:bg-brand-orange hover:text-white transition-colors">
            + Add New Product
          </button>
          <button className="px-6 py-3 bg-gray-100 text-text-main font-bold rounded-xl hover:bg-gray-200 transition-colors">
            Open New Accounting Day
          </button>
        </div>
      </div>
    </div>
  );
}