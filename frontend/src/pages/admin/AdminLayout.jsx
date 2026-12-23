import { NavLink, Outlet, Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard, Package, Tags, Grid2X2,
  Receipt, Users, CalendarDays, Wallet, FileBarChart, ChefHat
} from 'lucide-react';
import useAuthStore from '../../store/authStore';

export default function AdminLayout() {
  const { t } = useTranslation();
  const { user } = useAuthStore();
  const location = useLocation();

  const isCashier = user?.role === 'cashier';

  // Cashiers default directly to Products when opening Admin
  if (isCashier && location.pathname === '/admin') {
    return <Navigate to="/admin/products" replace />;
  }

  const allNavGroups = [
    {
      id: "analytics",
      title: t('admin_group_analytics') || "Analytics & Audit",
      roles: ['superadmin', 'admin', 'manager'],
      items: [
        { to: "/admin", icon: LayoutDashboard, label: t('admin_nav_dashboard') || "Dashboard", end: true },
        { to: "/admin/reports", icon: FileBarChart, label: t('admin_nav_reports') || "Reports" },
      ]
    },
    {
      id: "operations",
      title: t('admin_group_operations') || "Operations & Cash",
      roles: ['superadmin', 'admin', 'manager', 'cashier'],
      items: [
        { to: "/admin/accounting", icon: CalendarDays, label: t('admin_nav_shifts') || "Shifts", roles: ['superadmin', 'admin', 'manager'] },
        { to: "/admin/expenses", icon: Wallet, label: t('admin_nav_expenses') || "Expenses", roles: ['superadmin', 'admin', 'manager'] },
        { to: "/admin/inventory", icon: Receipt, label: t('admin_nav_inventory') || "Storeroom", roles: ['superadmin', 'admin', 'manager', 'cashier'] },
      ]
    },
    {
      id: "catalog",
      title: t('admin_group_catalog') || "Catalog & Floor",
      roles: ['superadmin', 'admin', 'manager', 'cashier'],
      items: [
        { to: "/admin/products", icon: Package, label: t('admin_nav_products') || "Products", roles: ['superadmin', 'admin', 'manager', 'cashier'] },
        { to: "/admin/categories", icon: Tags, label: t('admin_nav_categories') || "Categories", roles: ['superadmin', 'admin', 'manager', 'cashier'] },
        { to: "/admin/kitchens", icon: ChefHat, label: t('admin_nav_kitchens') || "Kitchens", roles: ['superadmin', 'admin', 'manager'] },
        { to: "/admin/floor", icon: Grid2X2, label: t('admin_nav_floor') || "Tables", roles: ['superadmin', 'admin', 'manager'] },
      ]
    },
    {
      id: "people",
      title: t('admin_group_people') || "People",
      roles: ['superadmin', 'admin', 'manager', 'cashier'],
      items: [
        { to: "/admin/hr", icon: Users, label: t('admin_nav_hr') || "HR & Staff", roles: ['superadmin', 'admin', 'manager', 'cashier'] },
      ]
    }
  ];

  const visibleGroups = allNavGroups
    .filter(g => g.roles.includes(user?.role) || user?.is_superuser)
    .map(g => ({
      ...g,
      items: g.items.filter(item => !item.roles || item.roles.includes(user?.role) || user?.is_superuser)
    }))
    .filter(g => g.items.length > 0);

  return (
    <div className="flex flex-col w-full h-full bg-bg-main overflow-hidden">

      <header className="bg-surface border-b border-border-light px-4 md:px-8 py-2.5 shrink-0 overflow-x-auto hide-scrollbar shadow-sm">
        <div className="flex items-center gap-4 sm:gap-6 min-w-max">
          {visibleGroups.map((group, groupIdx) => (
            <div key={group.id} className="flex items-center gap-3">
              {groupIdx > 0 && (
                <div className="h-6 w-px bg-border-light" />
              )}

              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-text-muted px-1">
                  {group.title}
                </span>

                <div className="flex items-center gap-1.5 p-1 bg-bg-main/60 dark:bg-stone-900/40 rounded-2xl border border-border-light/60">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) => `
                        flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold transition-all text-xs
                        ${isActive
                          ? 'bg-brand-orange text-white shadow-md shadow-brand-orange/20 scale-[1.02]'
                          : 'text-text-muted hover:text-text-main hover:bg-surface'
                        }
                      `}
                    >
                      <item.icon size={14} />
                      <span>{item.label}</span>
                    </NavLink>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-8">
        <Outlet />
      </main>

    </div>
  );
}