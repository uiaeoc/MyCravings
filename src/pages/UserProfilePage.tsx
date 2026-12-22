import {
  AlertTriangle,
  CalendarDays,
  Check,
  Globe2,
  Heart,
  Lock,
  RefreshCw,
  UserPlus,
  UserRound,
  UserX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ProductCard, ProductGridSkeleton } from '@/components/products/ProductCard';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getErrorCode, getErrorMessage } from '@/lib/errors';
import { emitDataChanged } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { formatDate } from '@/lib/utils';
import type { FriendRequestView, Product, ProfileLookup } from '@/types/database';

type ActionKind = 'send' | 'cancel' | 'accept' | 'decline';

export function UserProfilePage() {
  const { t, i18n } = useTranslation();
  const { username = '' } = useParams<{ username: string }>();
  const navigate = useNavigate();
  const { profile: me } = useAuth();
  const { toast } = useToast();
  const lang = i18n.language;

  const [lookup, setLookup] = useState<ProfileLookup | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<'notFound' | 'generic' | null>(null);
  const [request, setRequest] = useState<FriendRequestView | null>(null);
  const [actionBusy, setActionBusy] = useState<ActionKind | null>(null);

  const [products, setProducts] = useState<Product[]>([]);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [wishlistError, setWishlistError] = useState(false);
  const [wishlistTick, setWishlistTick] = useState(0);

  const restricted = Boolean(me?.is_restricted);

  const loadProfile = useCallback(async (): Promise<ProfileLookup | null> => {
    const { data, error } = await supabase.rpc('get_profile', { p_username: username });
    if (error || !data || data.length === 0) {
      setLookup(null);
      setErrorCode(getErrorCode(error) === 'USER_NOT_FOUND' ? 'notFound' : 'generic');
      return null;
    }
    setErrorCode(null);
    setLookup(data[0] ?? null);
    return data[0] ?? null;
  }, [username]);

  // Load the profile whenever the username in the URL changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLookup(null);
    setRequest(null);
    setProducts([]);
    setErrorCode(null);
    void loadProfile().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadProfile]);

  // A pending incoming / outgoing request is needed to accept, decline or cancel it.
  useEffect(() => {
    if (!lookup || (lookup.relation !== 'incoming' && lookup.relation !== 'outgoing') || lookup.is_self) {
      setRequest(null);
      return;
    }
    const direction = lookup.relation;
    const targetId = lookup.id;
    let cancelled = false;
    void supabase.rpc('list_friend_requests').then(({ data, error }) => {
      if (cancelled) return;
      if (error || !data) return;
      setRequest(data.find((row) => row.direction === direction && row.user_id === targetId) ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [lookup]);

  // Wishlist visibility is decided server-side by get_profile and enforced again by RLS.
  useEffect(() => {
    if (!lookup || !lookup.wishlist_visible) {
      setProducts([]);
      setWishlistLoading(false);
      setWishlistError(false);
      return;
    }
    const targetId = lookup.id;
    let cancelled = false;
    setWishlistLoading(true);
    setWishlistError(false);
    void (async () => {
      const { data: rows, error: rowsError } = await supabase
        .from('wishlists')
        .select('product_id, created_at')
        .eq('user_id', targetId)
        .order('created_at', { ascending: false });
      if (cancelled) return;
      if (rowsError || !rows) {
        setWishlistError(true);
        setWishlistLoading(false);
        return;
      }
      const ids = rows.map((row) => row.product_id);
      if (ids.length === 0) {
        setProducts([]);
        setWishlistLoading(false);
        return;
      }
      const { data: productRows, error: productsError } = await supabase
        .from('products')
        .select('*')
        .in('id', ids);
      if (cancelled) return;
      if (productsError || !productRows) {
        setWishlistError(true);
        setWishlistLoading(false);
        return;
      }
      const map = new Map(productRows.map((product) => [product.id, product]));
      setProducts(
        ids
          .map((id) => map.get(id))
          .filter((product): product is Product => product !== undefined && product.is_available),
      );
      setWishlistLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [lookup, wishlistTick]);

  const ensureRequest = async (): Promise<FriendRequestView | null> => {
    if (request) return request;
    if (!lookup) return null;
    const direction = lookup.relation;
    if (direction !== 'incoming' && direction !== 'outgoing') return null;
    const { data, error } = await supabase.rpc('list_friend_requests');
    if (error || !data) return null;
    const match = data.find((row) => row.direction === direction && row.user_id === lookup.id) ?? null;
    setRequest(match);
    return match;
  };

  const runAction = async (kind: ActionKind) => {
    if (!lookup || actionBusy) return;
    if (restricted) {
      toast.error(t('errors.codes.ACCOUNT_RESTRICTED'));
      return;
    }
    setActionBusy(kind);
    try {
      let failed = false;
      if (kind === 'send') {
        const { error } = await supabase.rpc('send_friend_request', { p_username: lookup.username });
        if (error) {
          toast.error(getErrorMessage(error, t));
          failed = true;
        } else {
          toast.success(t('friends.requestSent', { username: lookup.username }));
        }
      } else {
        const pending = await ensureRequest();
        if (!pending) {
          toast.error(t('errors.codes.REQUEST_NOT_FOUND'));
          failed = true;
        } else if (kind === 'cancel') {
          const { error } = await supabase.rpc('cancel_friend_request', { p_request_id: pending.id });
          if (error) {
            toast.error(getErrorMessage(error, t));
            failed = true;
          } else {
            toast.info(t('friends.requestCanceled'));
          }
        } else {
          const { error } = await supabase.rpc('respond_friend_request', {
            p_request_id: pending.id,
            p_accept: kind === 'accept',
          });
          if (error) {
            toast.error(getErrorMessage(error, t));
            failed = true;
          } else if (kind === 'accept') {
            toast.success(t('friends.requestAccepted', { username: lookup.username }));
          } else {
            toast.info(t('friends.requestDeclined'));
          }
        }
      }
      if (!failed) emitDataChanged('friends', 'activity');
      await loadProfile();
    } finally {
      setActionBusy(null);
    }
  };

  const retry = () => {
    setLoading(true);
    void loadProfile().finally(() => setLoading(false));
  };

  // Hooks are all above this point — safe to redirect early.
  if (lookup?.is_self) return <Navigate to="/profile" replace />;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="overflow-hidden rounded-4xl border border-cream-200 bg-white/80">
          <Skeleton className="h-32 w-full rounded-none sm:h-40" />
          <div className="px-5 pb-6 sm:px-8">
            <div className="-mt-14 flex items-end gap-4">
              <Skeleton className="size-28 rounded-full ring-4 ring-white" />
              <div className="flex-1 space-y-2 pb-2">
                <Skeleton className="h-6 w-44" />
                <Skeleton className="h-4 w-28" />
              </div>
            </div>
            <Skeleton className="mt-5 h-16 w-full rounded-2xl" />
          </div>
        </div>
        <ProductGridSkeleton count={3} />
      </div>
    );
  }

  if (errorCode === 'notFound') {
    return (
      <EmptyState
        icon={UserX}
        tone="orange"
        title={t('user.notFoundTitle')}
        body={t('user.notFoundBody')}
        action={
          <Button onClick={() => navigate('/')}>{t('user.backHome')}</Button>
        }
      />
    );
  }

  if (errorCode === 'generic' || !lookup) {
    return (
      <EmptyState
        icon={AlertTriangle}
        tone="berry"
        title={t('common.error')}
        body={t('user.loadError')}
        action={
          <Button variant="outline" startIcon={<RefreshCw />} onClick={retry}>
            {t('common.retry')}
          </Button>
        }
      />
    );
  }

  const isPrivate = lookup.privacy === 'friends';
  const bioVisible = lookup.bio_visible;
  const bio = lookup.bio?.trim() ?? '';

  return (
    <div className="space-y-7">
      {/* ── Profile card ── */}
      <section className="relative overflow-hidden rounded-4xl border border-cream-200 bg-white/90 shadow-soft animate-fade-up">
        <div className="relative h-32 overflow-hidden bg-gradient-to-br from-tangerine-200 via-honey-100 to-cream-100 sm:h-40">
          <div className="bg-dots-soft pointer-events-none absolute inset-0 opacity-60" aria-hidden />
          <div className="pointer-events-none absolute -end-10 -top-16 size-52 rounded-full bg-tangerine-300/40 blur-2xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-20 start-1/4 size-48 rounded-full bg-white/50 blur-2xl" aria-hidden />
        </div>

        <div className="relative z-10 px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-4">
            <Avatar
              src={lookup.avatar_url}
              name={lookup.username}
              size="xl"
              className="-mt-14 rounded-full text-5xl shadow-lift ring-4 ring-white sm:-mt-16"
            />

            {/* Relation actions */}
            <div className="flex flex-wrap items-center gap-2 pb-1">
              {lookup.relation === 'none' ? (
                <Button
                  startIcon={<UserPlus />}
                  loading={actionBusy === 'send'}
                  disabled={restricted || (actionBusy !== null && actionBusy !== 'send')}
                  title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                  onClick={() => void runAction('send')}
                >
                  {t('friends.addFriend')}
                </Button>
              ) : null}

              {lookup.relation === 'outgoing' ? (
                <Button
                  variant="outline"
                  loading={actionBusy === 'cancel'}
                  disabled={restricted || (actionBusy !== null && actionBusy !== 'cancel')}
                  title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                  onClick={() => void runAction('cancel')}
                >
                  {t('friends.cancelRequest')}
                </Button>
              ) : null}

              {lookup.relation === 'incoming' ? (
                <>
                  <Button
                    variant="outline"
                    startIcon={<X />}
                    loading={actionBusy === 'decline'}
                    disabled={restricted || (actionBusy !== null && actionBusy !== 'decline')}
                    title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                    onClick={() => void runAction('decline')}
                  >
                    {t('friends.decline')}
                  </Button>
                  <Button
                    startIcon={<Check />}
                    loading={actionBusy === 'accept'}
                    disabled={restricted || (actionBusy !== null && actionBusy !== 'accept')}
                    title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                    onClick={() => void runAction('accept')}
                  >
                    {t('friends.accept')}
                  </Button>
                </>
              ) : null}

              {lookup.relation === 'friend' ? (
                <span className="inline-flex items-center gap-2 rounded-full border border-sage-400/40 bg-sage-100/70 px-4 py-2 text-sm font-extrabold text-sage-700">
                  <UserRound className="size-4" aria-hidden />
                  {t('friends.relation.friend')}
                </span>
              ) : null}
            </div>
          </div>

          <div className="mt-4 min-w-0">
            <h1 className="break-words font-display text-[1.9rem] font-bold leading-tight text-cocoa-900 sm:text-4xl">
              @{lookup.username}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {lookup.relation === 'friend' ? (
                <Badge tone="sage">
                  <Check className="size-3" aria-hidden />
                  {t('friends.relation.friend')}
                </Badge>
              ) : lookup.relation === 'incoming' ? (
                <Badge tone="honey">{t('friends.relation.incoming')}</Badge>
              ) : lookup.relation === 'outgoing' ? (
                <Badge tone="sky">{t('friends.relation.outgoing')}</Badge>
              ) : null}
              <Badge tone={isPrivate ? 'grape' : 'sage'}>
                {isPrivate ? <Lock className="size-3" aria-hidden /> : <Globe2 className="size-3" aria-hidden />}
                {isPrivate ? t('user.privateBadge') : t('user.publicBadge')}
              </Badge>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-cocoa-400">
                <CalendarDays className="size-3.5" aria-hidden />
                {t('profile.memberSince', { date: formatDate(lookup.created_at, lang) })}
              </span>
            </div>
                    </div>

          <div className="mt-5 rounded-3xl border border-cream-200 bg-cream-50/80 px-4 py-3.5">
            {bioVisible ? (
              bio ? (
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-cocoa-700" dir="auto">
                  {bio}
                </p>
              ) : (
                <p className="text-[15px] italic leading-relaxed text-cocoa-400">{t('friends.noBio')}</p>
              )
            ) : (
              <p className="flex items-center gap-2 text-[15px] italic leading-relaxed text-cocoa-400">
                <Lock className="size-4 shrink-0" aria-hidden />
                {t('user.bioHidden', { username: lookup.username })}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* ── Wishlist ── */}
      <section aria-labelledby="user-wishlist-heading">
        <div className="mb-4 flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-2xl bg-berry-100 text-berry-600">
            <Heart className="size-5" aria-hidden />
          </span>
          <h2 id="user-wishlist-heading" className="text-xl font-semibold text-cocoa-900 sm:text-2xl">
            {t('user.wishlistTitle', { username: lookup.username })}
          </h2>
        </div>

        {!lookup.wishlist_visible ? (
          <EmptyState
            icon={Lock}
            tone="cream"
            title={t('user.wishlistLockedTitle')}
            body={t('user.wishlistLockedBody', { username: lookup.username })}
          />
        ) : wishlistLoading ? (
          <ProductGridSkeleton count={3} />
        ) : wishlistError ? (
          <EmptyState
            icon={AlertTriangle}
            tone="berry"
            title={t('common.error')}
            body={t('wishlist.loadError')}
            action={
              <Button variant="outline" startIcon={<RefreshCw />} onClick={() => setWishlistTick((tick) => tick + 1)}>
                {t('common.retry')}
              </Button>
            }
          />
        ) : products.length === 0 ? (
          <EmptyState
            icon={Heart}
            tone="berry"
            title={t('wishlist.emptyTitle')}
            body={t('user.wishlistEmpty', { username: lookup.username })}
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
