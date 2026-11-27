import { NavLink, Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  LayoutDashboard, Package, Tags, Grid2X2,
  Receipt, Users, CalendarDays, Wallet, FileBarChart, ChefHat
} from 'lucide-react';

export default function AdminLayout() {
  const { t } = useTranslation();

  const navItems = [
    { to: "/admin", icon: LayoutDashboard, label: t('admin_nav_dashboard') || "Dashboard", end: true },
    { to: "/admin/products", icon: Package, label: t('admin_nav_products') || "Products" },
    { to: "/admin/categories", icon: Tags, label: t('admin_nav_categories') || "Categories" },
    { to: "/admin/kitchens", icon: ChefHat, label: t('admin_nav_kitchens') || "Kitchens" },
    { to: "/admin/floor", icon: Grid2X2, label: t('admin_nav_floor') || "Tables" },
    { to: "/admin/inventory", icon: Receipt, label: t('admin_nav_inventory') || "Inventory" },
    { to: "/admin/hr", icon: Users, label: t('admin_nav_hr') || "HR" },
    { to: "/admin/accounting", icon: CalendarDays, label: t('admin_nav_shifts') || "Shifts" },
    { to: "/admin/expenses", icon: Wallet, label: t('admin_nav_expenses') || "Expenses" },
    { to: "/admin/reports", icon: FileBarChart, label: t('admin_nav_reports') || "Reports" },
  ];

  return (
    <div className="flex flex-col w-full h-full bg-bg-main">
      <div className="bg-surface border-b border-border-light px-4 md:px-8 py-3 shrink-0 overflow-x-auto hide-scrollbar">
        <div className="flex items-center gap-2 md:gap-4 min-w-max">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `
                flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold transition-all text-xs sm:text-sm md:text-base
                ${isActive
                  ? 'bg-brand-orange text-white shadow-md shadow-brand-orange/20'
                  : 'text-text-muted hover:bg-brand-orange-light hover:text-brand-orange'
                }
              `}
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 md:p-8">
        <Outlet />
      </div>
    </div>
  );
}