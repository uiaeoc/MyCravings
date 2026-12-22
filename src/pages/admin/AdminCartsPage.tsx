import {
  AlertTriangle,
  ArrowRight,
  Check,
  Clock,
  PartyPopper,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CartsBarChart } from '@/components/admin/CartsBarChart';
import { CartStatusBadge } from '@/components/carts/CartStatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { getErrorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { cn, timeAgo } from '@/lib/utils';
import type { DashboardStats } from '@/types/database';

export function AdminCartsPage() {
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

  const header = (
    <PageHeader
      title={t('admin.carts.title')}
      subtitle={t('admin.carts.subtitle')}
      icon={ShoppingBag}
      actions={
        <Button
          variant="outline"
          size="icon"
          aria-label={t('common.refresh')}
          title={t('common.refresh')}
          loading={refreshing}
          onClick={() => void handleRefresh()}
        >
          {refreshing ? null : <RefreshCw className="size-4" aria-hidden />}
        </Button>
      }
    />
  );

  if (loading) {
    return (
      <div aria-busy="true">
        {header}
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-24 rounded-3xl" />
            ))}
          </div>
          <Skeleton className="h-72 rounded-4xl" />
          <Skeleton className="h-72 rounded-4xl" />
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div>
        {header}
        <EmptyState
          icon={AlertTriangle}
          tone="berry"
          title={t('common.error')}
          body={error ?? t('admin.carts.loadError')}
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
      </div>
    );
  }

  const chips: Array<{
    key: string;
    label: string;
    value: number;
    icon: typeof ShoppingBag;
    bubble: string;
  }> = [
    {
      key: 'total',
      label: t('admin.carts.total'),
      value: stats.carts,
      icon: ShoppingBag,
      bubble: 'bg-tangerine-100 text-tangerine-700',
    },
    {
      key: 'pending',
      label: t('admin.carts.pending'),
      value: stats.carts_pending,
      icon: Clock,
      bubble: 'bg-honey-100 text-honey-600',
    },
    {
      key: 'accepted',
      label: t('admin.carts.accepted'),
      value: stats.carts_accepted,
      icon: Check,
      bubble: 'bg-sage-100 text-sage-700',
    },
    {
      key: 'declined',
      label: t('admin.carts.declined'),
      value: stats.carts_declined,
      icon: X,
      bubble: 'bg-berry-100 text-berry-600',
    },
    {
      key: 'completed',
      label: t('admin.carts.completed'),
      value: stats.carts_completed,
      icon: PartyPopper,
      bubble: 'bg-sky-100 text-sky-700',
    },
  ];

  const total14 = stats.daily_carts.reduce((sum, point) => sum + point.count, 0);

  return (
    <div>
      {header}

      <div className="space-y-5">
        {/* ── Status counters ── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {chips.map((chip, index) => {
            const Icon = chip.icon;
            return (
              <div
                key={chip.key}
                className="flex animate-fade-up items-center gap-3 rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft"
                style={{ animationDelay: `${index * 50}ms` }}
              >
                <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl', chip.bubble)}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-2xl font-bold leading-none tabular-nums text-cocoa-900">{chip.value}</p>
                  <p className="mt-1.5 truncate text-[13px] font-bold text-cocoa-500">{chip.label}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Chart ── */}
        <CartsBarChart
          data={stats.daily_carts}
          title={t('admin.carts.chart')}
          totalLabel={t('admin.carts.chartTotal', { count: total14 })}
          emptyLabel={t('admin.dashboard.chartEmpty')}
        />

        {/* ── Latest carts ── */}
        <section className="rounded-4xl border border-cream-200 bg-white/85 p-5 shadow-soft sm:p-6">
          <div className="mb-4 flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-sage-100 text-sage-700">
              <ShoppingBag className="size-[18px]" aria-hidden />
            </span>
            <h2 className="text-base font-semibold text-cocoa-900 sm:text-lg">{t('admin.carts.recentTitle')}</h2>
          </div>

          {stats.recent_carts.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              tone="cream"
              title={t('admin.carts.emptyTitle')}
              body={t('admin.carts.emptyBody')}
              className="py-9"
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-cream-200 text-[12px] font-extrabold uppercase tracking-wide text-cocoa-400">
                    <tr>
                      <th className="px-3 py-3 text-start">{t('admin.carts.colSender')}</th>
                      <th className="px-3 py-3 text-start">{t('admin.carts.colRecipient')}</th>
                      <th className="px-3 py-3 text-start">{t('admin.carts.colItems')}</th>
                      <th className="px-3 py-3 text-start">{t('admin.carts.colUnits')}</th>
                      <th className="px-3 py-3 text-start">{t('admin.carts.colStatus')}</th>
                      <th className="px-3 py-3 text-start">{t('admin.carts.colSent')}</th>
                      <th className="px-3 py-3 text-start">{t('admin.carts.colReplied')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cream-200">
                    {stats.recent_carts.map((cart) => (
                      <tr key={cart.id} className="align-middle transition hover:bg-cream-50/70">
                        <td className="whitespace-nowrap px-3 py-3 font-extrabold text-cocoa-900" dir="ltr">
                          @{cart.sender_username}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-extrabold text-cocoa-900" dir="ltr">
                          @{cart.recipient_username}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums text-cocoa-700">{cart.items_count}</td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums text-cocoa-700">{cart.units_count}</td>
                        <td className="whitespace-nowrap px-3 py-3">
                          <CartStatusBadge status={cart.status} />
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[13px] font-semibold text-cocoa-500">
                          {timeAgo(cart.created_at, lang)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-[13px] font-semibold text-cocoa-500">
                          {cart.responded_at ? timeAgo(cart.responded_at, lang) : <span className="text-cocoa-300">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <ul className="space-y-3 md:hidden">
                {stats.recent_carts.map((cart) => (
                  <li key={cart.id} className="rounded-3xl border border-cream-200 bg-cream-50/60 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-cocoa-900" dir="ltr">
                        <span className="truncate">@{cart.sender_username}</span>
                        <ArrowRight className="size-3.5 shrink-0 text-cocoa-300 rtl:rotate-180" aria-hidden />
                        <span className="truncate">@{cart.recipient_username}</span>
                      </p>
                      <CartStatusBadge status={cart.status} />
                    </div>
                    <p className="mt-2 text-[13px] font-semibold text-cocoa-500">
                      {t('admin.dashboard.cartMeta', {
                        items: cart.items_count,
                        units: cart.units_count,
                        count: cart.units_count,
                      })}
                      <span className="mx-1.5 text-cocoa-300">·</span>
                      {timeAgo(cart.created_at, lang)}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <p className="flex items-start gap-2 rounded-3xl border border-cream-200 bg-cream-100/70 px-4 py-3 text-[13px] leading-relaxed text-cocoa-500">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
          <span>{t('admin.carts.privacyNote')}</span>
        </p>
      </div>
    </div>
  );
}
