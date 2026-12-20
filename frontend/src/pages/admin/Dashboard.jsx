import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TrendingUp, Users, Package, Clock, Plus, PlayCircle } from 'lucide-react';
import api from '../../lib/axios';
import useVenueStore from '../../store/venueStore';

export default function Dashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const venueName = useVenueStore((state) => state.venueName) || 'Zemen POS';
  const [stats, setStats] = useState({
    products: 0,
    categories: 0,
    activeShift: null,
    todaysSales: 0.0,
    activePersonnel: 0
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const [prodRes, catRes, shiftRes, reportRes, usersRes] = await Promise.all([
          api.get('products/'),
          api.get('categories/'),
          api.get('accounting-days/current_shift/').catch(() => ({ data: { active_shift: null } })),
          api.get('reports/dashboard/').catch(() => ({ data: { summary: { todays_sales: 0 } } })),
          api.get('auth/public-users/').catch(() => ({ data: [] }))
        ]);

        const todaySales = reportRes.data?.summary?.todays_sales ?? reportRes.data?.summary?.revenue ?? 0.0;

        setStats({
          products: prodRes.data.length,
          categories: catRes.data.length,
          activeShift: shiftRes.data.active_shift,
          todaysSales: Number(todaySales),
          activePersonnel: usersRes.data.length || 0
        });
      } catch (error) {
        console.error("Error fetching dashboard statistics", error);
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
        <div className="text-text-muted text-xs font-bold uppercase tracking-wider mb-1">{title}</div>
        <div className="text-text-main text-2xl md:text-3xl font-extrabold">{value}</div>
      </div>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-text-main">
          {t('welcome_admin', { venueName }) || `Welcome to ${venueName} Admin`}
        </h1>
        <p className="text-text-muted mt-1 text-sm">{t('dashboard_subtitle')}</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <StatCard
          icon={TrendingUp}
          title={t('todays_sales')}
          value={`${stats.todaysSales.toFixed(2)} Nfk`}
          colorClass="bg-brand-orange"
        />
        <StatCard
          icon={Package}
          title={t('total_products')}
          value={stats.products}
          colorClass="bg-blue-500"
        />
        <StatCard
          icon={Users}
          title={t('active_employees')}
          value={stats.activePersonnel > 0 ? stats.activePersonnel : '—'}
          colorClass="bg-green-500"
        />
        <StatCard
          icon={Clock}
          title={t('active_shift')}
          value={stats.activeShift ? (stats.activeShift.name || t('free')) : t('free')}
          colorClass={stats.activeShift ? "bg-emerald-500" : "bg-stone-500"}
        />
      </div>

      <div className="bg-surface p-6 md:p-8 rounded-3xl border border-border-light shadow-sm">
        <h2 className="text-lg font-bold text-text-main mb-4">{t('quick_actions')}</h2>
        <div className="flex flex-wrap gap-4">
          <button
            onClick={() => navigate('/admin/products')}
            className="px-6 py-3 bg-brand-orange-light text-brand-orange font-bold text-sm rounded-xl hover:bg-brand-orange hover:text-white transition-colors flex items-center gap-2"
          >
            <Plus size={16} /> {t('add_new_product')}
          </button>
          <button
            onClick={() => navigate('/admin/accounting')}
            className="px-6 py-3 bg-bg-main border border-border-light text-text-main font-bold text-sm rounded-xl hover:bg-gray-100 dark:hover:bg-stone-800 transition-colors flex items-center gap-2"
          >
            <PlayCircle size={16} /> {t('open_new_shift')}
          </button>
        </div>
      </div>
    </div>
  );
}