import {
  AlertTriangle,
  Check,
  CheckCheck,
  Clock,
  Inbox,
  MessageCircle,
  PartyPopper,
  RefreshCw,
  Send,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { CartStatusBadge } from '@/components/carts/CartStatusBadge';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProductImage } from '@/components/products/ProductImage';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/contexts/ToastContext';
import { getErrorMessage } from '@/lib/errors';
import { DATA_CHANGED_EVENT, emitDataChanged } from '@/lib/events';
import { localizedName } from '@/lib/localize';
import { supabase } from '@/lib/supabase';
import { cn, timeAgo } from '@/lib/utils';
import type { CartItem, CartListRow, CartStatus, Product } from '@/types/database';

type CartRole = 'received' | 'sent';
type FilterKey = 'all' | CartStatus;
type ActionKind = 'accept' | 'decline' | 'complete';

const FILTERS: FilterKey[] = ['all', 'pending', 'accepted', 'declined', 'completed'];

interface DialogState {
  cart: CartListRow;
  kind: ActionKind;
}

export function CartsPage({ role }: { role: CartRole }) {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const lang = i18n.language;

  const [carts, setCarts] = useState<CartListRow[]>([]);
  const [itemsByCart, setItemsByCart] = useState<Map<string, CartItem[]>>(new Map());
  const [products, setProducts] = useState<Map<string, Product>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [busy, setBusy] = useState<{ id: string; kind: ActionKind } | null>(null);

  const load = useCallback(async () => {
    const { data, error: cartsError } = await supabase.rpc('list_my_carts', { p_role: role });
    if (cartsError || !data) {
      setError(true);
      setLoading(false);
      return;
    }

    const cartIds = data.map((cart) => cart.id);
    let items: CartItem[] = [];
    let productRows: Product[] = [];

    if (cartIds.length > 0) {
      const itemsRes = await supabase.from('cart_items').select('*').in('cart_id', cartIds);
      if (itemsRes.error || !itemsRes.data) {
        setError(true);
        setLoading(false);
        return;
      }
      items = itemsRes.data;
      const productIds = Array.from(new Set(items.map((item) => item.product_id)));
      if (productIds.length > 0) {
        const productsRes = await supabase.from('products').select('*').in('id', productIds);
        if (productsRes.error || !productsRes.data) {
          setError(true);
          setLoading(false);
          return;
        }
        productRows = productsRes.data;
      }
    }

    const grouped = new Map<string, CartItem[]>();
    for (const item of items) {
      const list = grouped.get(item.cart_id);
      if (list) list.push(item);
      else grouped.set(item.cart_id, [item]);
    }

    setItemsByCart(grouped);
    setProducts(new Map(productRows.map((product) => [product.id, product])));
    setCarts(data);
    setError(false);
    setLoading(false);
  }, [role]);

  // Reset and reload whenever the side (received / sent) changes.
  useEffect(() => {
    setLoading(true);
    setFilter('all');
    setDialog(null);
    setBusy(null);
    void load();
  }, [load]);

  // Realtime pushes arrive as "carts" data-changed events.
  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const scopes = (event as CustomEvent<{ scopes?: string[] }>).detail?.scopes ?? [];
      if (scopes.includes('carts')) void load();
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [load]);

  const counts = useMemo(() => {
    const base: Record<FilterKey, number> = { all: carts.length, pending: 0, accepted: 0, declined: 0, completed: 0 };
    for (const cart of carts) base[cart.status] += 1;
    return base;
  }, [carts]);

  const visible = useMemo(
    () => (filter === 'all' ? carts : carts.filter((cart) => cart.status === filter)),
    [carts, filter],
  );

  const confirmAction = async () => {
    if (!dialog) return;
    const { cart, kind } = dialog;
    setBusy({ id: cart.id, kind });

    let actionError: unknown = null;
    if (kind === 'complete') {
      const { error: err } = await supabase.rpc('complete_cart', { p_cart_id: cart.id });
      actionError = err;
    } else {
      const { error: err } = await supabase.rpc('respond_cart', {
        p_cart_id: cart.id,
        p_accept: kind === 'accept',
      });
      actionError = err;
    }

    if (actionError) {
      setBusy(null);
      toast.error(getErrorMessage(actionError, t));
      throw actionError;
    }

    if (kind === 'accept') {
      toast.success(t('carts.acceptedToast', { username: cart.counterpart_username }));
    } else if (kind === 'decline') {
      toast.info(t('carts.declinedToast'));
    } else {
      toast.success(t('carts.completedToast'));
    }

    setBusy(null);
    emitDataChanged('carts', 'activity');
    await load();
  };

  const title = role === 'received' ? t('carts.received.title') : t('carts.sent.title');
  const subtitle = role === 'received' ? t('carts.received.subtitle') : t('carts.sent.subtitle');

  const dialogCopy = dialog
    ? dialog.kind === 'accept'
      ? {
          title: t('carts.acceptTitle'),
          body: t('carts.acceptBody', { username: dialog.cart.counterpart_username }),
          confirmLabel: t('carts.acceptConfirm'),
          variant: 'primary' as const,
          icon: Check,
        }
      : dialog.kind === 'decline'
        ? {
            title: t('carts.declineTitle'),
            body: t('carts.declineBody', { username: dialog.cart.counterpart_username }),
            confirmLabel: t('carts.declineConfirm'),
            variant: 'danger' as const,
            icon: X,
          }
        : {
            title: t('carts.completeTitle'),
            body: t('carts.completeBody', { username: dialog.cart.counterpart_username }),
            confirmLabel: t('carts.completeConfirm'),
            variant: 'primary' as const,
            icon: PartyPopper,
          }
    : null;

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        icon={role === 'received' ? Inbox : Send}
        actions={
          <Button
            variant="outline"
            size="sm"
            startIcon={<RefreshCw />}
            onClick={() => void load()}
            aria-label={t('common.refresh')}
          >
            {t('common.refresh')}
          </Button>
        }
      />

      {/* Filters */}
      {!loading && !error && carts.length > 0 ? (
        <div className="no-scrollbar -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('carts.filters.all')}>
          {FILTERS.map((key) => {
            const active = filter === key;
            const countValue = counts[key];
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(key)}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition',
                  active
                    ? 'border-cocoa-900 bg-cocoa-900 text-cream-50 shadow-soft'
                    : 'border-cream-200 bg-white/80 text-cocoa-600 hover:border-cream-300 hover:text-cocoa-900',
                )}
              >
                {t(`carts.filters.${key}`)}
                <span
                  className={cn(
                    'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold leading-none',
                    active ? 'bg-cream-50/20 text-cream-50' : 'bg-cream-200 text-cocoa-600',
                  )}
                >
                  {countValue}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {loading ? (
        <div className="space-y-4">
          {[0, 1].map((i) => (
            <div key={i} className="rounded-4xl border border-cream-200 bg-white/70 p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="size-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <Skeleton className="mt-4 h-16 w-full rounded-2xl" />
              <div className="mt-4 space-y-2">
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          tone="berry"
          title={t('common.error')}
          body={t('carts.loadError')}
          action={
            <Button variant="outline" onClick={() => void load()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : carts.length === 0 ? (
        role === 'received' ? (
          <EmptyState icon={Inbox} tone="sky" title={t('carts.received.emptyTitle')} body={t('carts.received.emptyBody')} />
        ) : (
          <EmptyState
            icon={ShoppingBag}
            tone="orange"
            title={t('carts.sent.emptyTitle')}
            body={t('carts.sent.emptyBody')}
            action={
              <Button startIcon={<ShoppingBag />} onClick={() => navigate('/')}>
                {t('carts.sent.goHome')}
              </Button>
            }
          />
        )
      ) : visible.length === 0 ? (
        <EmptyState
          icon={Inbox}
          tone="cream"
          title={t('carts.emptyFilterTitle')}
          body={t('carts.emptyFilterBody')}
          action={
            <Button variant="outline" onClick={() => setFilter('all')}>
              {t('carts.filters.all')}
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {visible.map((cart) => {
            const items = itemsByCart.get(cart.id) ?? [];
            const isBusy = busy?.id === cart.id;
            const pendingReceived = role === 'received' && cart.status === 'pending';
            const canComplete = cart.status === 'accepted';
            return (
              <article
                key={cart.id}
                className="animate-fade-up rounded-4xl border border-cream-200 bg-white/90 p-4 shadow-soft transition hover:shadow-lift sm:p-5"
              >
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar src={cart.counterpart_avatar_url} name={cart.counterpart_username} size="md" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-cocoa-400">
                        {role === 'received' ? t('carts.from') : t('carts.to')}
                      </p>
                      <p className="truncate font-display text-lg font-semibold leading-tight text-cocoa-900">
                        @{cart.counterpart_username}
                      </p>
                      <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-cocoa-400">
                        <Clock className="size-3.5" aria-hidden />
                        {t('carts.sentOn', { when: timeAgo(cart.created_at, lang) })}
                      </p>
                    </div>
                  </div>
                  <CartStatusBadge status={cart.status} className="mt-1" />
                </div>

                {/* Note */}
                {cart.note.trim() ? (
                  <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-cream-100 px-3.5 py-3">
                    <MessageCircle className="mt-0.5 size-4 shrink-0 text-tangerine-600" aria-hidden />
                    <p className="min-w-0 text-sm leading-relaxed text-cocoa-700">
                      <span className="me-1.5 font-extrabold text-cocoa-500">{t('carts.note')}:</span>
                      <span dir="auto">{cart.note}</span>
                    </p>
                  </div>
                ) : null}

                {/* Items */}
                <div className="mt-4">
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-cocoa-400">
                    {t('carts.items')} · {t('carts.itemsCount', { count: items.length })}
                  </p>
                  {items.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-cream-300 px-4 py-3 text-sm font-semibold text-cocoa-400">
                      {t('carts.noItems')}
                    </p>
                  ) : (
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {items.map((item) => {
                        const product = products.get(item.product_id);
                        const name = product ? localizedName(product, lang) : t('common.unknown');
                        const unavailable = !product || !product.is_available;
                        return (
                          <li
                            key={item.id}
                            className={cn(
                              'flex items-center gap-3 rounded-2xl border border-cream-200 bg-cream-50/70 p-2',
                              unavailable && 'opacity-80',
                            )}
                          >
                            <div className="size-12 shrink-0 overflow-hidden rounded-xl bg-cream-200">
                              <ProductImage
                                src={product?.image_url}
                                alt={name}
                                className={cn('size-full object-cover', unavailable && 'grayscale')}
                                iconClassName="size-5"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-extrabold text-cocoa-900">{name}</p>
                              {unavailable ? (
                                <p className="text-[11px] font-bold text-cocoa-400">{t('carts.unavailableItem')}</p>
                              ) : null}
                            </div>
                            <span
                              dir="ltr"
                              className="inline-flex h-7 shrink-0 items-center rounded-full bg-tangerine-100 px-2.5 text-xs font-extrabold text-tangerine-800"
                            >
                              ×{item.quantity}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                {/* Status meta + actions */}
                <div className="mt-4 flex flex-col gap-3 border-t border-cream-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5 text-xs font-bold text-cocoa-400">
                    {cart.responded_at ? (
                      <p>{t('carts.respondedOn', { when: timeAgo(cart.responded_at, lang) })}</p>
                    ) : null}
                    {cart.completed_at ? (
                      <p>{t('carts.completedOn', { when: timeAgo(cart.completed_at, lang) })}</p>
                    ) : null}
                    {cart.status === 'pending' ? (
                      <p className={cn(role === 'received' && 'font-extrabold text-honey-600')}>
                        {role === 'received'
                          ? t('carts.needsReply')
                          : t('carts.waitingReply', { username: cart.counterpart_username })}
                      </p>
                    ) : null}
                  </div>

                  {(pendingReceived || canComplete) && (
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      {pendingReceived ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            startIcon={<X />}
                            loading={isBusy && busy?.kind === 'decline'}
                            disabled={busy !== null && !(isBusy && busy?.kind === 'decline')}
                            onClick={() => setDialog({ cart, kind: 'decline' })}
                          >
                            {isBusy && busy?.kind === 'decline' ? t('carts.declining') : t('carts.decline')}
                          </Button>
                          <Button
                            size="sm"
                            startIcon={<Check />}
                            loading={isBusy && busy?.kind === 'accept'}
                            disabled={busy !== null && !(isBusy && busy?.kind === 'accept')}
                            onClick={() => setDialog({ cart, kind: 'accept' })}
                          >
                            {isBusy && busy?.kind === 'accept' ? t('carts.accepting') : t('carts.accept')}
                          </Button>
                        </>
                      ) : null}
                      {canComplete ? (
                        <Button
                          variant="soft"
                          size="sm"
                          startIcon={<CheckCheck />}
                          loading={isBusy && busy?.kind === 'complete'}
                          disabled={busy !== null && !(isBusy && busy?.kind === 'complete')}
                          onClick={() => setDialog({ cart, kind: 'complete' })}
                        >
                          {isBusy && busy?.kind === 'complete' ? t('carts.completing') : t('carts.complete')}
                        </Button>
                      ) : null}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={dialog !== null}
        onClose={() => {
          if (!busy) setDialog(null);
        }}
        onConfirm={confirmAction}
        title={dialogCopy?.title ?? ''}
        body={dialogCopy?.body}
        confirmLabel={dialogCopy?.confirmLabel ?? ''}
        variant={dialogCopy?.variant ?? 'primary'}
        icon={dialogCopy?.icon}
      />
    </div>
  );
}
