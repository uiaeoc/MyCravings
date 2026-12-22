import { FolderOpen, LayoutDashboard, PackageOpen, ShieldCheck, ShoppingBag, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { cn } from '@/lib/utils';

const TABS = [
  { to: '/admin', key: 'dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/products', key: 'products', icon: PackageOpen, end: false },
  { to: '/admin/categories', key: 'categories', icon: FolderOpen, end: false },
  { to: '/admin/users', key: 'users', icon: Users, end: false },
  { to: '/admin/carts', key: 'carts', icon: ShoppingBag, end: false },
] as const;

export function AdminLayout() {
  const { t } = useTranslation();

  return (
    <div>
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} icon={ShieldCheck} />

      <nav
        aria-label={t('admin.title')}
        className="no-scrollbar -mx-1 mb-6 flex items-center gap-1 overflow-x-auto rounded-2xl border border-cream-200 bg-cream-200/60 p-1"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cn(
                  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-bold transition-all duration-200',
                  isActive
                    ? 'bg-white text-cocoa-900 shadow-soft'
                    : 'text-cocoa-500 hover:bg-white/50 hover:text-cocoa-800',
                )
              }
            >
              <Icon className="size-4" aria-hidden />
              <span className="whitespace-nowrap">{t(`admin.nav.${tab.key}`)}</span>
            </NavLink>
          );
        })}
      </nav>

      <Outlet />
    </div>
  );
}
