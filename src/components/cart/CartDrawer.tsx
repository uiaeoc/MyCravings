import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Minus,
  Plus,
  Send,
  ShoppingBag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ProductImage } from '@/components/products/ProductImage';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { Spinner } from '@/components/ui/Spinner';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { useToast } from '@/contexts/ToastContext';
import { useProductMap } from '@/hooks/useProducts';
import { LIMITS } from '@/lib/constants';
import { emitDataChanged } from '@/lib/events';
import { getErrorMessage } from '@/lib/errors';
import { localizedName } from '@/lib/localize';
import { supabase } from '@/lib/supabase';
import { cn, formatPrice } from '@/lib/utils';
import type { FriendSummary, Product } from '@/types/database';

const NOTE_PREFIX = 'mc_cart_note_v1:';

function readStoredNote(uid: string | null): string {
  if (!uid) return '';
  try {
    return window.localStorage.getItem(NOTE_PREFIX + uid) ?? '';
  } catch {
    return '';
  }
}

function writeStoredNote(uid: string | null, note: string): void {
  if (!uid) return;
  try {
    if (note) window.localStorage.setItem(NOTE_PREFIX + uid, note);
    else window.localStorage.removeItem(NOTE_PREFIX + uid);
  } catch {
    // ignore storage failures
  }
}

export function CartDrawer() {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const { lines, count, isOpen, closeCart, setQty, add, remove, removeMany, clear } = useCart();
  const { toast } = useToast();
  const [note, setNote] = useState('');
  const [sendOpen, setSendOpen] = useState(false);
  const [clearOpen, setClearOpen] = useState(false);
  const uid = user?.id ?? null;
  const isRtl = i18n.dir() === 'rtl';
  const restricted = Boolean(profile?.is_restricted);

  const ids = useMemo(() => lines.map((line) => line.productId), [lines]);
  const { map: products, loading: productsLoading } = useProductMap(ids);

  // Load the note for whoever is signed in, and keep it persistent while they type.
  useEffect(() => {
    setNote(readStoredNote(uid));
  }, [uid]);

  const updateNote = (value: string) => {
    setNote(value);
    writeStoredNote(uid, value);
  };

  // Lock page scroll while the drawer is open, and close on Escape.
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !sendOpen && !clearOpen) closeCart();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [isOpen, sendOpen, clearOpen, closeCart]);

  // Close the send modal whenever the drawer itself closes.
  useEffect(() => {
    if (!isOpen) {
      setSendOpen(false);
      setClearOpen(false);
    }
  }, [isOpen]);

  const unavailableIds = useMemo(() => {
    if (productsLoading) return [];
    return lines
      .filter((line) => {
        const product = products.get(line.productId);
        return !product || !product.is_available;
      })
      .map((line) => line.productId);
  }, [lines, products, productsLoading]);

  const noteTooLong = note.length > LIMITS.NOTE_MAX;
  const canSend = count > 0 && !restricted && !noteTooLong && unavailableIds.length === 0 && !productsLoading;

  const navigate = useNavigate();

  const handleSent = () => {
    setSendOpen(false);
    updateNote('');
    clear();
    closeCart();
    navigate('/carts/sent');
  };

  const openSend = () => {
    if (restricted) {
      toast.error(t('errors.codes.ACCOUNT_RESTRICTED'));
      return;
    }
    if (noteTooLong) {
      toast.error(t('cart.noteTooLong', { max: LIMITS.NOTE_MAX }));
      return;
    }
    setSendOpen(true);
  };

  return (
    <>
      <AnimatePresence>
        {isOpen ? (
          <div className="fixed inset-0 z-[60]" key="cart-drawer">
            <motion.div
              className="absolute inset-0 bg-cocoa-900/45 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={closeCart}
              aria-hidden
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={t('cart.title')}
              initial={{ x: isRtl ? '-100%' : '100%' }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? '-100%' : '100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 34 }}
              className="absolute inset-y-0 end-0 flex w-full max-w-md flex-col border-s border-cream-200 bg-cream-50 shadow-lift"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-3 border-b border-cream-200 px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-2xl bg-tangerine-100 text-tangerine-700">
                    <ShoppingBag className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-xl font-semibold leading-tight text-cocoa-900">{t('cart.title')}</h2>
                    <p className="text-[13px] font-semibold text-cocoa-500">
                      {t('cart.itemsCount', { count: lines.length })}
                      {count > 0 ? ` · ${t('cart.unitCount', { count })}` : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeCart}
                  aria-label={t('common.close')}
                  className="grid size-10 place-items-center rounded-full text-cocoa-500 transition hover:bg-cream-200 hover:text-cocoa-900"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>

              {/* Body */}
              <div className="scrollbar-thin-soft min-h-0 flex-1 overflow-y-auto px-5 py-4">
                {lines.length === 0 ? (
                  <EmptyState
                    icon={ShoppingBag}
                    title={t('cart.emptyTitle')}
                    body={t('cart.emptyBody')}
                    tone="orange"
                    className="mt-6 border-cream-300 py-10"
                    action={
                      <Button
                        onClick={() => {
                          closeCart();
                          navigate('/discover');
                        }}
                      >
                        {t('cart.browse')}
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-3">
                    {unavailableIds.length > 0 ? (
                      <div className="flex items-start gap-3 rounded-2xl border border-honey-400/50 bg-honey-100/80 p-3.5">
                        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-honey-600" aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold leading-relaxed text-cocoa-800">
                            {t('cart.unavailableNotice')}
                          </p>
                          <button
                            type="button"
                            onClick={() => removeMany(unavailableIds)}
                            className="mt-2 text-sm font-extrabold text-tangerine-700 underline-offset-2 hover:underline"
                          >
                            {t('cart.removeUnavailable')}
                          </button>
                        </div>
                      </div>
                    ) : null}

                    <p className="px-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-cocoa-400">
                      {t('cart.reviewTitle')}
                    </p>

                    {lines.map((line) => {
                      const product = products.get(line.productId);
                      if (!product) {
                        return productsLoading ? (
                          <div
                            key={line.productId}
                            className="flex items-center gap-3 rounded-2xl border border-cream-200 bg-white/80 p-3"
                          >
                            <Skeleton className="size-20 shrink-0 rounded-2xl" />
                            <div className="flex-1 space-y-2">
                              <Skeleton className="h-4 w-2/3" />
                              <Skeleton className="h-3.5 w-1/3" />
                              <Skeleton className="h-9 w-28 rounded-full" />
                            </div>
                          </div>
                        ) : null;
                      }
                      return (
                        <CartLineRow
                          key={line.productId}
                          product={product}
                          qty={line.qty}
                          onAdd={() => add(product)}
                          onSetQty={(qty) => setQty(product.id, qty)}
                          onRemove={() => remove(product.id)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Footer */}
              {lines.length > 0 ? (
                <div className="space-y-3 border-t border-cream-200 bg-white/70 px-5 pb-5 pt-4">
                  <div>
                    <div className="mb-1.5 flex items-end justify-between gap-2">
                      <label htmlFor="cart-note" className="text-sm font-bold text-cocoa-700">
                        {t('cart.noteLabel')}
                      </label>
                      <span
                        className={cn(
                          'text-[12px] font-bold tabular-nums',
                          noteTooLong ? 'text-berry-600' : 'text-cocoa-400',
                        )}
                      >
                        {note.length}/{LIMITS.NOTE_MAX}
                      </span>
                    </div>
                    <textarea
                      id="cart-note"
                      rows={2}
                      value={note}
                      onChange={(event) => updateNote(event.target.value)}
                      placeholder={t('cart.notePlaceholder')}
                      aria-invalid={noteTooLong || undefined}
                      className={cn(
                        'w-full resize-none rounded-2xl border bg-white px-4 py-2.5 text-[15px] leading-relaxed text-cocoa-900 shadow-[inset_0_1px_2px_rgba(64,47,37,0.04)] transition placeholder:text-cocoa-400/80 focus:outline-none focus:ring-4',
                        noteTooLong
                          ? 'border-berry-400 focus:border-berry-400 focus:ring-berry-100'
                          : 'border-cream-300 focus:border-tangerine-400 focus:ring-tangerine-100',
                      )}
                    />
                    {noteTooLong ? (
                      <p className="mt-1.5 text-[13px] font-semibold text-berry-600" role="alert">
                        {t('cart.noteTooLong', { max: LIMITS.NOTE_MAX })}
                      </p>
                    ) : null}
                  </div>

                  {restricted ? (
                    <p className="rounded-2xl bg-honey-100 px-3.5 py-2.5 text-[13px] font-bold leading-relaxed text-cocoa-800">
                      {t('errors.codes.ACCOUNT_RESTRICTED')}
                    </p>
                  ) : null}

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => setClearOpen(true)}
                      startIcon={<Trash2 />}
                      className="shrink-0"
                    >
                      {t('cart.clear')}
                    </Button>
                    <Button
                      className="min-w-0 flex-1"
                      onClick={openSend}
                      disabled={!canSend}
                      startIcon={<Send className="rtl:-scale-x-100" />}
                    >
                      {t('cart.send')}
                    </Button>
                  </div>
                </div>
              ) : null}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      <SendCartModal
        open={sendOpen}
        onClose={() => setSendOpen(false)}
        lines={lines}
        note={note}
        products={products}
        onSent={handleSent}
      />

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={() => {
          clear();
          updateNote('');
          toast.info(t('cart.cleared'));
        }}
        title={t('cart.clearConfirmTitle')}
        body={t('cart.clearConfirmBody')}
        confirmLabel={t('cart.clearConfirm')}
        variant="danger"
        icon={Trash2}
      />
    </>
  );
}

function CartLineRow({
  product,
  qty,
  onAdd,
  onSetQty,
  onRemove,
}: {
  product: Product;
  qty: number;
  onAdd: () => void;
  onSetQty: (qty: number) => void;
  onRemove: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const name = localizedName(product, lang);
  const unavailable = !product.is_available;

  return (
    <div
      className={cn(
        'flex items-stretch gap-3 rounded-2xl border border-cream-200 bg-white/90 p-3 shadow-soft',
        unavailable && 'opacity-80',
      )}
    >
      <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-cream-200">
        <ProductImage
          src={product.image_url}
          alt={t('products.imageAlt', { name })}
          className={cn('size-full object-cover', unavailable && 'grayscale')}
        />
        {unavailable ? (
          <span className="absolute inset-x-0 bottom-0 bg-cocoa-900/80 px-1 py-0.5 text-center text-[10px] font-extrabold text-cream-50">
            {t('products.unavailable')}
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-display text-[15px] font-semibold leading-snug text-cocoa-900">
              {name}
            </h3>
            {product.price !== null ? (
              <p dir="ltr" className="mt-0.5 text-start text-sm font-bold text-tangerine-700">
                {formatPrice(product.price, product.currency, lang)}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onRemove}
            aria-label={t('cart.remove')}
            title={t('products.removeFromCart')}
            className="-me-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-cocoa-400 transition hover:bg-berry-100 hover:text-berry-600"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <div className="inline-flex h-9 items-center gap-1 rounded-full border border-cream-300 bg-cream-50 p-1">
            <button
              type="button"
              onClick={() => onSetQty(qty - 1)}
              aria-label={qty === 1 ? t('products.removeFromCart') : t('products.decrement')}
              className="grid size-7 place-items-center rounded-full bg-white text-cocoa-700 shadow-soft transition hover:bg-cream-100 active:scale-95"
            >
              <Minus className="size-3.5" aria-hidden />
            </button>
            <span className="min-w-7 text-center text-sm font-extrabold tabular-nums text-cocoa-900">
              {qty}
            </span>
            <button
              type="button"
              onClick={onAdd}
              disabled={unavailable}
              aria-label={t('products.increment')}
              className="grid size-7 place-items-center rounded-full bg-tangerine-600 text-white shadow-soft transition hover:bg-tangerine-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="size-3.5" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SendCartModal({
  open,
  onClose,
  lines,
  note,
  products,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  lines: Array<{ productId: string; qty: number }>;
  note: string;
  products: Map<string, Product>;
  onSent: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const loadFriends = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const { data, error } = await supabase.rpc('list_friends');
    if (error || !data) {
      setLoadError(true);
    } else {
      setFriends(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    setSelected(null);
    void loadFriends();
  }, [open, loadFriends]);

  const selectedFriend = friends.find((f) => f.id === selected) ?? null;
  const totalUnits = lines.reduce((sum, line) => sum + line.qty, 0);

  const handleSend = async () => {
    if (!selectedFriend || sending) return;
    setSending(true);
    try {
      const items = lines.map((line) => ({ product_id: line.productId, quantity: line.qty }));
      const { error } = await supabase.rpc('create_cart', {
        p_recipient: selectedFriend.id,
        p_note: note,
        p_items: items,
      });
      if (error) {
        toast.error(getErrorMessage(error, t));
        return;
      }
      toast.success(
        t('cart.sendSuccess', { username: selectedFriend.username }),
        t('cart.sentHint', { username: selectedFriend.username }),
      );
      emitDataChanged('carts', 'products', 'activity');
      onSent();
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!sending) onClose();
      }}
      title={t('cart.sendTitle')}
      description={t('cart.sendSubtitle')}
      size="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={sending}>
            {t('common.cancel')}
          </Button>
          <Button
            onClick={() => void handleSend()}
            loading={sending}
            disabled={!selectedFriend || lines.length === 0}
            startIcon={<Send className="rtl:-scale-x-100" />}
          >
            {sending
              ? t('cart.sending')
              : selectedFriend
                ? t('cart.sendingTo', { username: selectedFriend.username })
                : t('cart.send')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {/* Cart preview */}
        <div className="rounded-2xl border border-cream-200 bg-white/80 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-extrabold text-cocoa-800">
              {t('cart.itemsCount', { count: lines.length })} · {t('cart.unitCount', { count: totalUnits })}
            </p>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {lines.slice(0, 6).map((line) => {
              const product = products.get(line.productId);
              if (!product) return null;
              return (
                <span
                  key={line.productId}
                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-cream-100 px-2.5 py-1 text-xs font-bold text-cocoa-700"
                >
                  <span className="truncate">{localizedName(product, i18n.language)}</span>
                  <span className="shrink-0 text-tangerine-700">×{line.qty}</span>
                </span>
              );
            })}
            {lines.length > 6 ? (
              <span className="inline-flex items-center rounded-full bg-cream-100 px-2.5 py-1 text-xs font-extrabold text-cocoa-500">
                +{lines.length - 6}
              </span>
            ) : null}
          </div>
          {note.trim() ? (
            <p className="mt-2.5 rounded-xl bg-cream-100/80 px-3 py-2 text-sm leading-relaxed text-cocoa-700">
              <span className="font-extrabold text-cocoa-500">{t('cart.noteLabel')}: </span>
              <span dir="auto">{note.trim()}</span>
            </p>
          ) : null}
        </div>

        {/* Friend picker */}
        <div>
          <p className="mb-2 text-sm font-bold text-cocoa-700">{t('cart.recipientLabel')}</p>

          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-2xl border border-cream-200 bg-white/70 p-3">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              ))}
              <p className="pt-1 text-center text-[13px] font-semibold text-cocoa-400">{t('cart.friendsLoading')}</p>
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-berry-400/40 bg-berry-100/60 p-4 text-center">
              <p className="text-sm font-bold text-berry-600">{t('errors.generic')}</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={() => void loadFriends()}>
                {t('common.retry')}
              </Button>
            </div>
          ) : friends.length === 0 ? (
            <EmptyState
              icon={Users}
              title={t('cart.noFriendsTitle')}
              body={t('cart.noFriendsBody')}
              tone="orange"
              className="px-4 py-7"
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    onClose();
                    navigate('/friends?tab=search');
                  }}
                >
                  {t('cart.findFriends')}
                </Button>
              }
            />
          ) : (
            <div
              role="radiogroup"
              aria-label={t('cart.recipientLabel')}
              className="scrollbar-thin-soft max-h-64 space-y-2 overflow-y-auto pe-1"
            >
              {friends.map((friend) => {
                const active = selected === friend.id;
                return (
                  <button
                    key={friend.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelected(friend.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-2xl border p-2.5 text-start transition',
                      active
                        ? 'border-tangerine-400 bg-tangerine-50 shadow-[0_0_0_3px_rgba(245,132,74,0.15)]'
                        : 'border-cream-200 bg-white/80 hover:border-cream-300 hover:bg-white',
                    )}
                  >
                    <Avatar src={friend.avatar_url} name={friend.username} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-extrabold text-cocoa-900">
                        @{friend.username}
                      </span>
                      <span className="block truncate text-xs text-cocoa-500">
                        {friend.bio || t('friends.noBio')}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'grid size-5 shrink-0 place-items-center rounded-full border-2 transition',
                        active ? 'border-tangerine-600 bg-tangerine-600' : 'border-cream-300 bg-white',
                      )}
                      aria-hidden
                    >
                      {active ? <span className="size-2 rounded-full bg-white" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {sending ? (
          <div className="flex justify-center pt-1">
            <Spinner label={t('cart.sending')} />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
