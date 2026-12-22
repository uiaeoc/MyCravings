import {
  ArrowRight,
  FolderOpen,
  PackageOpen,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  UserCheck,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CartsBarChart } from '@/components/admin/CartsBarChart';
import { CartStatusBadge } from '@/components/carts/CartStatusBadge';
import { ProductImage } from '@/components/products/ProductImage';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { getErrorMessage } from '@/lib/errors';
import { localizedName } from '@/lib/localize';
import { describeAdminAction } from '@/lib/notify';
import { supabase } from '@/lib/supabase';
import { cn, timeAgo } from '@/lib/utils';
import type { AdminActionType, DashboardStats } from '@/types/database';

interface StatConfig {
  key: 'users' | 'products' | 'categories' | 'carts';
  label: string;
  value: number;
  sub: string;
  icon: LucideIcon;
  bubble: string;
}

function actionIcon(action: AdminActionType): LucideIcon {
  if (action.startsWith('product')) return PackageOpen;
  if (action.startsWith('categor')) return FolderOpen;
  if (action === 'warning_sent') return ShieldCheck;
  if (action === 'user_status_updated') return UserCheck;
  if (action === 'user_deleted') return UserRound;
  return Users;
}

export function AdminDashboardPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase.rpc('admin_dashboard_stats');
    if (err || !data) {
      setError(getErrorMessage(err, t));
      return;
    }
    setError(null);
    setStats(data);
  }, [t]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void load().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5" aria-busy="true">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-32 rounded-4xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <Skeleton className="h-72 rounded-4xl lg:col-span-3" />
          <Skeleton className="h-72 rounded-4xl lg:col-span-2" />
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-4xl" />
          <Skeleton className="h-64 rounded-4xl" />
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <EmptyState
        icon={RefreshCw}
        tone="berry"
        title={t('common.error')}
        body={error ?? t('admin.dashboard.loadError')}
        action={
          <Button
            variant="outline"
            startIcon={<RefreshCw />}
            onClick={() => {
              setLoading(true);
              void load().finally(() => setLoading(false));
            }}
          >
            {t('common.retry')}
          </Button>
        }
      />
    );
  }

  const cards: StatConfig[] = [
    {
      key: 'users',
      label: t('admin.dashboard.users'),
      value: stats.users,
      sub: t('admin.dashboard.usersSub', { count: stats.users_new_7d }),
      icon: Users,
      bubble: 'bg-tangerine-100 text-tangerine-700',
    },
    {
      key: 'products',
      label: t('admin.dashboard.products'),
      value: stats.products,
      sub: t('admin.dashboard.productsSub', { count: stats.products_available }),
      icon: PackageOpen,
      bubble: 'bg-honey-100 text-honey-600',
    },
    {
      key: 'categories',
      label: t('admin.dashboard.categories'),
      value: stats.categories,
      sub: t('admin.dashboard.categoriesSub'),
      icon: FolderOpen,
      bubble: 'bg-sky-100 text-sky-700',
    },
    {
      key: 'carts',
      label: t('admin.dashboard.carts'),
      value: stats.carts,
      sub: t('admin.dashboard.cartsSub', { count: stats.carts_pending, completed: stats.carts_completed }),
      icon: ShoppingBag,
      bubble: 'bg-sage-100 text-sage-700',
    },
  ];

  return (
    <div className="space-y-5">
      {/* ── Stat cards ── */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card, index) => {
          const Icon = card.icon;
          return (
            <div
              key={card.key}
              className="animate-fade-up rounded-4xl border border-cream-200 bg-white/85 p-5 shadow-soft"
              style={{ animationDelay: `${index * 60}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold uppercase tracking-wide text-cocoa-400">{card.label}</p>
                  <p className="mt-1.5 text-3xl font-bold leading-none tabular-nums text-cocoa-900">{card.value}</p>
                </div>
                <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl', card.bubble)}>
                  <Icon className="size-5" aria-hidden />
                </span>
              </div>
              <p className="mt-3 text-[13px] font-semibold text-cocoa-500">{card.sub}</p>
              {card.key === 'users' ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {stats.restricted_users > 0 ? (
                    <span className="rounded-full bg-honey-100 px-2.5 py-1 text-[11px] font-extrabold text-honey-600">
                      {t('admin.dashboard.restrictedUsers', { count: stats.restricted_users })}
                    </span>
                  ) : null}
                  {stats.disabled_users > 0 ? (
                    <span className="rounded-full bg-berry-100 px-2.5 py-1 text-[11px] font-extrabold text-berry-600">
                      {t('admin.dashboard.disabledUsers', { count: stats.disabled_users })}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* ── Chart + top products ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <CartsBarChart
          className="lg:col-span-3"
          data={stats.daily_carts}
          title={t('admin.dashboard.cartsChart')}
          totalLabel={t('admin.dashboard.chartTotal', {
            count: stats.daily_carts.reduce((sum, point) => sum + point.count, 0),
          })}
          emptyLabel={t('admin.dashboard.chartEmpty')}
        />

        <section className="rounded-4xl border border-cream-200 bg-white/85 p-5 shadow-soft sm:p-6 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-berry-100 text-berry-600">
              <TrendingUp className="size-[18px]" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-cocoa-900 sm:text-lg">{t('admin.dashboard.topProducts')}</h2>
              <p className="text-xs leading-relaxed text-cocoa-500">{t('admin.dashboard.topProductsSub')}</p>
            </div>
          </div>

          {stats.top_products.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-cream-300 bg-cream-50/60 px-4 py-8 text-center text-sm font-semibold text-cocoa-400">
              {t('admin.dashboard.noProducts')}
            </p>
          ) : (
            <ol className="space-y-2.5">
              {stats.top_products.map((product, index) => (
                <li key={product.id} className="flex items-center gap-3 rounded-2xl border border-cream-200 bg-cream-50/60 p-2.5">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-xs font-extrabold tabular-nums text-cocoa-500 shadow-soft">
                    {index + 1}
                  </span>
                  <ProductImage
                    src={product.image_url}
                    alt={localizedName(product, lang)}
                    className="size-11 shrink-0 rounded-xl object-cover"
                    iconClassName="size-5"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-cocoa-900">
                      {localizedName(product, lang)}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-cocoa-500">
                      {t('admin.dashboard.addedTimes', { count: product.add_count })}
                      <span className="mx-1.5 text-cocoa-300">·</span>
                      {t('admin.dashboard.wishlistSaves', { count: product.wishlist_count })}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* ── Recent carts + admin actions ── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-4xl border border-cream-200 bg-white/85 p-5 shadow-soft sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-sage-100 text-sage-700">
                <ShoppingBag className="size-[18px]" aria-hidden />
              </span>
              <h2 className="text-base font-semibold text-cocoa-900 sm:text-lg">{t('admin.dashboard.recentCarts')}</h2>
            </div>
            <Link
              to="/admin/carts"
              className="inline-flex items-center gap-1 text-[13px] font-bold text-tangerine-700 transition hover:text-tangerine-800"
            >
              {t('admin.dashboard.viewAllCarts')}
              <ArrowRight className="size-3.5 rtl:rotate-180" aria-hidden />
            </Link>
          </div>

          {stats.recent_carts.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-cream-300 bg-cream-50/60 px-4 py-8 text-center text-sm font-semibold text-cocoa-400">
              {t('admin.dashboard.noCarts')}
            </p>
          ) : (
            <ul className="divide-y divide-cream-200">
              {stats.recent_carts.map((cart) => (
                <li key={cart.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-cocoa-900" dir="ltr">
                      <span className="text-start">@{cart.sender_username}</span>
                      <ArrowRight className="mx-1.5 inline size-3.5 text-cocoa-300 rtl:rotate-180" aria-hidden />
                      <span>@{cart.recipient_username}</span>
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-cocoa-500">
                      {t('admin.dashboard.cartMeta', { items: cart.items_count, units: cart.units_count, count: cart.units_count })}
                      <span className="mx-1.5 text-cocoa-300">·</span>
                      {timeAgo(cart.created_at, lang)}
                    </p>
                  </div>
                  <CartStatusBadge status={cart.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-4xl border border-cream-200 bg-white/85 p-5 shadow-soft sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-grape-100 text-grape-700">
                <ShieldCheck className="size-[18px]" aria-hidden />
              </span>
              <h2 className="text-base font-semibold text-cocoa-900 sm:text-lg">{t('admin.dashboard.recentActions')}</h2>
            </div>
            <Button size="sm" variant="ghost" startIcon={<RefreshCw />} loading={refreshing} onClick={() => void handleRefresh()}>
              {t('common.refresh')}
            </Button>
          </div>

          {stats.recent_actions.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-cream-300 bg-cream-50/60 px-4 py-8 text-center text-sm font-semibold text-cocoa-400">
              {t('admin.dashboard.actionsEmpty')}
            </p>
          ) : (
            <ul className="space-y-3">
              {stats.recent_actions.map((action) => {
                const Icon = actionIcon(action.action);
                return (
                  <li key={action.id} className="flex items-start gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-cream-100 text-cocoa-500">
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-snug text-cocoa-800">
                        {describeAdminAction(action.action, action.details, t)}
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-cocoa-400">
                        {action.admin_username ? `@${action.admin_username}` : t('admin.title')}
                        <span className="mx-1.5 text-cocoa-300">·</span>
                        {timeAgo(action.created_at, lang)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <p className="flex items-start gap-2 rounded-3xl border border-cream-200 bg-cream-100/70 px-4 py-3 text-[13px] leading-relaxed text-cocoa-500">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
        <span>{t('admin.dashboard.privacyNote')}</span>
      </p>
    </div>
  );
}
