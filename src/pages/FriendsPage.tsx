import {
  AlertTriangle,
  Check,
  Clock,
  Search,
  SearchX,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { LIMITS } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { emitDataChanged, DATA_CHANGED_EVENT } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { cn, formatDate, timeAgo } from '@/lib/utils';
import type {
  FriendRequestView,
  FriendSummary,
  Relation,
  UserSearchResult,
} from '@/types/database';

type TabKey = 'friends' | 'requests' | 'search';

const RELATION_TONE: Record<Relation, BadgeTone> = {
  friend: 'sage',
  incoming: 'honey',
  outgoing: 'sky',
  none: 'neutral',
  self: 'orange',
};

export function FriendsPage() {
  const { t, i18n } = useTranslation();
  const { profile } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const restricted = Boolean(profile?.is_restricted);
  const lang = i18n.language;

  const tabParam = searchParams.get('tab');
  const tab: TabKey = tabParam === 'requests' || tabParam === 'search' ? tabParam : 'friends';

  const setTab = (next: TabKey) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'friends') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  const [friends, setFriends] = useState<FriendSummary[]>([]);
  const [requests, setRequests] = useState<FriendRequestView[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [results, setResults] = useState<UserSearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [searchTick, setSearchTick] = useState(0);

  const loadLists = useCallback(async () => {
    const [friendsRes, requestsRes] = await Promise.all([
      supabase.rpc('list_friends'),
      supabase.rpc('list_friend_requests'),
    ]);
    if (friendsRes.error || requestsRes.error || !friendsRes.data || !requestsRes.data) {
      setListError(true);
      return;
    }
    setListError(false);
    setFriends(friendsRes.data);
    setRequests(requestsRes.data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setListLoading(true);
    void loadLists().finally(() => {
      if (!cancelled) setListLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [loadLists]);

  // Realtime pushes (via notifications context) and actions in other tabs refresh this page.
  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const scopes = (event as CustomEvent<{ scopes?: string[] }>).detail?.scopes ?? [];
      if (!scopes.includes('friends')) return;
      void loadLists();
      setSearchTick((tick) => tick + 1);
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [loadLists]);

  // Debounced username search (separate from the product search on Discover).
  const cleanQuery = searchInput.trim().replace(/^@+/, '');
  useEffect(() => {
    if (cleanQuery.length < LIMITS.FRIENDS_SEARCH_MIN) {
      setResults(null);
      setSearching(false);
      setSearchError(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setSearchError(false);
    const timer = window.setTimeout(() => {
      void supabase
        .rpc('search_users', { p_query: cleanQuery })
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error || !data) {
            setSearchError(true);
            setResults([]);
          } else {
            setResults(data);
          }
          setSearching(false);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cleanQuery, searchTick]);

  const incoming = useMemo(() => requests.filter((r) => r.direction === 'incoming'), [requests]);
  const outgoing = useMemo(() => requests.filter((r) => r.direction === 'outgoing'), [requests]);

  const findRequest = useCallback(
    (direction: 'incoming' | 'outgoing', userId: string) =>
      requests.find((r) => r.direction === direction && r.user_id === userId),
    [requests],
  );

  const run = async (key: string, action: () => Promise<void>) => {
    if (busy) return;
    if (restricted) {
      toast.error(t('errors.codes.ACCOUNT_RESTRICTED'));
      return;
    }
    setBusy(key);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  };

  const handleSend = (username: string) =>
    run(`add:${username}`, async () => {
      const { error } = await supabase.rpc('send_friend_request', { p_username: username });
      if (error) {
        toast.error(getErrorMessage(error, t));
        return;
      }
      toast.success(t('friends.requestSent', { username }));
      emitDataChanged('friends', 'activity');
      setSearchTick((tick) => tick + 1);
      await loadLists();
    });

  const handleRespond = (request: FriendRequestView, accept: boolean) =>
    run(`${accept ? 'accept' : 'decline'}:${request.id}`, async () => {
      const { error } = await supabase.rpc('respond_friend_request', {
        p_request_id: request.id,
        p_accept: accept,
      });
      if (error) {
        toast.error(getErrorMessage(error, t));
        await loadLists();
        return;
      }
      if (accept) toast.success(t('friends.requestAccepted', { username: request.username }));
      else toast.info(t('friends.requestDeclined'));
      emitDataChanged('friends', 'activity');
      setSearchTick((tick) => tick + 1);
      await loadLists();
    });

  const handleCancel = (requestId: string) =>
    run(`cancel:${requestId}`, async () => {
      const { error } = await supabase.rpc('cancel_friend_request', { p_request_id: requestId });
      if (error) {
        toast.error(getErrorMessage(error, t));
        await loadLists();
        return;
      }
      toast.info(t('friends.requestCanceled'));
      emitDataChanged('friends', 'activity');
      setSearchTick((tick) => tick + 1);
      await loadLists();
    });

  const tabs: Array<TabItem<TabKey>> = [
    { key: 'friends', label: t('friends.tabs.friends'), icon: Users, count: friends.length },
    { key: 'requests', label: t('friends.tabs.requests'), icon: UserPlus, count: incoming.length, countTone: 'berry' },
    { key: 'search', label: t('friends.tabs.search'), icon: Search },
  ];

  return (
    <div>
      <PageHeader title={t('friends.title')} subtitle={t('friends.subtitle')} icon={Users} />

      <Tabs items={tabs} value={tab} onChange={setTab} ariaLabel={t('friends.title')} className="mb-6" stretch />

      {/* ── My friends ── */}
      {tab === 'friends' ? (
        <section aria-label={t('friends.tabs.friends')}>
          {listLoading ? (
            <ListSkeleton />
          ) : listError ? (
            <EmptyState
              icon={AlertTriangle}
              tone="berry"
              title={t('common.error')}
              body={t('friends.loadError')}
              action={
                <Button variant="outline" onClick={() => void loadLists()}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : friends.length === 0 ? (
            <EmptyState
              icon={Users}
              tone="orange"
              title={t('friends.friendsEmptyTitle')}
              body={t('friends.friendsEmptyBody')}
              action={
                <Button startIcon={<Search />} onClick={() => setTab('search')}>
                  {t('friends.goSearch')}
                </Button>
              }
            />
          ) : (
            <>
              <p className="mb-4 px-1 text-sm font-extrabold text-cocoa-500">
                {t('friends.count', { count: friends.length })}
              </p>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {friends.map((friend) => (
                  <article
                    key={friend.id}
                    className="flex animate-fade-up items-start gap-4 rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft transition hover:shadow-lift"
                  >
                    <Link to={`/u/${friend.username}`} className="shrink-0 rounded-full" aria-label={friend.username}>
                      <Avatar src={friend.avatar_url} name={friend.username} size="md" />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link
                          to={`/u/${friend.username}`}
                          className="truncate font-display text-lg font-semibold text-cocoa-900 hover:text-tangerine-700"
                        >
                          @{friend.username}
                        </Link>
                        <Check className="size-4 shrink-0 text-sage-500" aria-hidden />
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-cocoa-500">
                        {friend.bio || t('friends.noBio')}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-cocoa-400">
                          {t('friends.friendsSince', { date: formatDate(friend.friends_since, lang) })}
                        </span>
                        <Link
                          to={`/u/${friend.username}`}
                          className="inline-flex h-8 items-center rounded-full border border-cream-300 bg-white px-3 text-xs font-bold text-cocoa-700 transition hover:bg-cream-100"
                        >
                          {t('friends.viewProfile')}
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      ) : null}

      {/* ── Requests ── */}
      {tab === 'requests' ? (
        <section aria-label={t('friends.tabs.requests')}>
          {listLoading ? (
            <ListSkeleton />
          ) : listError ? (
            <EmptyState
              icon={AlertTriangle}
              tone="berry"
              title={t('common.error')}
              body={t('friends.loadError')}
              action={
                <Button variant="outline" onClick={() => void loadLists()}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : requests.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              tone="sky"
              title={t('friends.requestsEmptyTitle')}
              body={t('friends.requestsEmptyBody')}
              action={
                <Button variant="outline" startIcon={<Search />} onClick={() => setTab('search')}>
                  {t('friends.goSearch')}
                </Button>
              }
            />
          ) : (
            <div className="space-y-8">
              <div>
                <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-cocoa-900">
                  {t('friends.incomingTitle')}
                  {incoming.length > 0 ? <Badge tone="berry">{incoming.length}</Badge> : null}
                </h2>
                {incoming.length === 0 ? (
                  <p className="rounded-3xl border border-dashed border-cream-300 bg-white/50 px-4 py-5 text-center text-sm font-semibold text-cocoa-400">
                    {t('friends.incomingEmpty')}
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {incoming.map((request) => (
                      <li
                        key={request.id}
                        className="flex animate-fade-up flex-col gap-4 rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3.5">
                          <Avatar src={request.avatar_url} name={request.username} size="md" />
                          <div className="min-w-0">
                            <Link
                              to={`/u/${request.username}`}
                              className="block truncate font-display text-lg font-semibold text-cocoa-900 hover:text-tangerine-700"
                            >
                              @{request.username}
                            </Link>
                            <p className="line-clamp-2 text-sm leading-relaxed text-cocoa-500">
                              {request.bio || t('friends.noBio')}
                            </p>
                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-cocoa-400">
                              <Clock className="size-3.5" aria-hidden />
                              {timeAgo(request.created_at, lang)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            startIcon={<Check />}
                            loading={busy === `accept:${request.id}`}
                            disabled={restricted || (busy !== null && busy !== `accept:${request.id}`)}
                            title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                            onClick={() => void handleRespond(request, true)}
                          >
                            {t('friends.accept')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            startIcon={<X />}
                            loading={busy === `decline:${request.id}`}
                            disabled={restricted || (busy !== null && busy !== `decline:${request.id}`)}
                            title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                            onClick={() => void handleRespond(request, false)}
                          >
                            {t('friends.decline')}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-cocoa-900">
                  {t('friends.outgoingTitle')}
                  {outgoing.length > 0 ? <Badge tone="sky">{outgoing.length}</Badge> : null}
                </h2>
                {outgoing.length === 0 ? (
                  <p className="rounded-3xl border border-dashed border-cream-300 bg-white/50 px-4 py-5 text-center text-sm font-semibold text-cocoa-400">
                    {t('friends.outgoingEmpty')}
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {outgoing.map((request) => (
                      <li
                        key={request.id}
                        className="flex animate-fade-up flex-col gap-4 rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3.5">
                          <Avatar src={request.avatar_url} name={request.username} size="md" />
                          <div className="min-w-0">
                            <Link
                              to={`/u/${request.username}`}
                              className="block truncate font-display text-lg font-semibold text-cocoa-900 hover:text-tangerine-700"
                            >
                              @{request.username}
                            </Link>
                            <p className="line-clamp-2 text-sm leading-relaxed text-cocoa-500">
                              {request.bio || t('friends.noBio')}
                            </p>
                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-cocoa-400">
                              <Clock className="size-3.5" aria-hidden />
                              {timeAgo(request.created_at, lang)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            loading={busy === `cancel:${request.id}`}
                            disabled={restricted || (busy !== null && busy !== `cancel:${request.id}`)}
                            title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                            onClick={() => void handleCancel(request.id)}
                          >
                            {t('friends.cancelRequest')}
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* ── Find friends ── */}
      {tab === 'search' ? (
        <section aria-label={t('friends.tabs.search')} className="space-y-5">
          <div className="rounded-4xl border border-cream-200 bg-white/75 p-4 shadow-soft sm:p-5">
            <Input
              label={t('friends.searchLabel')}
              startIcon={<Search />}
              placeholder={t('friends.searchPlaceholder')}
              dir="ltr"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              hint={t('friends.searchHint')}
              autoComplete="off"
              autoFocus
              endAdornment={
                searchInput ? (
                  <button
                    type="button"
                    onClick={() => setSearchInput('')}
                    aria-label={t('common.clear')}
                    className="grid size-9 place-items-center rounded-xl text-cocoa-400 transition hover:bg-cream-100 hover:text-cocoa-800"
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                ) : undefined
              }
            />
          </div>

          {cleanQuery.length < LIMITS.FRIENDS_SEARCH_MIN ? (
            <EmptyState
              icon={Search}
              tone="orange"
              title={t('friends.searchPromptTitle')}
              body={t('friends.searchPromptBody')}
            />
          ) : searching ? (
            <div>
              <p className="mb-3 px-1 text-sm font-bold text-cocoa-400">{t('friends.searching')}</p>
              <ListSkeleton />
            </div>
          ) : searchError ? (
            <EmptyState
              icon={AlertTriangle}
              tone="berry"
              title={t('common.error')}
              body={t('errors.generic')}
              action={
                <Button variant="outline" onClick={() => setSearchTick((tick) => tick + 1)}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : results && results.length === 0 ? (
            <EmptyState
              icon={SearchX}
              tone="honey"
              title={t('friends.searchEmptyTitle')}
              body={t('friends.searchEmptyBody')}
            />
          ) : results ? (
            <ul className="space-y-3">
              {results.map((result) => {
                const incomingReq = findRequest('incoming', result.id);
                const outgoingReq = findRequest('outgoing', result.id);
                const socialDisabled = restricted || busy !== null;
                return (
                  <li
                    key={result.id}
                    className="flex animate-fade-up flex-col gap-3 rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft sm:flex-row sm:items-center"
                  >
                    <Link
                      to={`/u/${result.username}`}
                      className="flex min-w-0 flex-1 items-center gap-3.5 rounded-2xl"
                    >
                      <Avatar src={result.avatar_url} name={result.username} size="md" />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-display text-lg font-semibold text-cocoa-900">
                            @{result.username}
                          </span>
                          <Badge tone={RELATION_TONE[result.relation]}>
                            {t(`friends.relation.${result.relation}`)}
                          </Badge>
                        </span>
                        <span className="mt-0.5 block text-xs font-bold text-cocoa-400">
                          {result.privacy === 'friends' ? t('user.privateBadge') : t('user.publicBadge')}
                        </span>
                      </span>
                    </Link>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {result.relation === 'none' ? (
                        <Button
                          size="sm"
                          startIcon={<UserPlus />}
                          loading={busy === `add:${result.username}`}
                          disabled={socialDisabled && busy !== `add:${result.username}`}
                          title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                          onClick={() => void handleSend(result.username)}
                        >
                          {t('friends.addFriend')}
                        </Button>
                      ) : null}

                      {result.relation === 'incoming' && incomingReq ? (
                        <>
                          <Button
                            size="sm"
                            startIcon={<Check />}
                            loading={busy === `accept:${incomingReq.id}`}
                            disabled={socialDisabled && busy !== `accept:${incomingReq.id}`}
                            title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                            onClick={() => void handleRespond(incomingReq, true)}
                          >
                            {t('friends.accept')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            startIcon={<X />}
                            loading={busy === `decline:${incomingReq.id}`}
                            disabled={socialDisabled && busy !== `decline:${incomingReq.id}`}
                            title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                            onClick={() => void handleRespond(incomingReq, false)}
                          >
                            {t('friends.decline')}
                          </Button>
                        </>
                      ) : null}

                      {result.relation === 'outgoing' && outgoingReq ? (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busy === `cancel:${outgoingReq.id}`}
                          disabled={socialDisabled && busy !== `cancel:${outgoingReq.id}`}
                          title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
                          onClick={() => void handleCancel(outgoingReq.id)}
                        >
                          {t('friends.cancelRequest')}
                        </Button>
                      ) : null}

                      <Link
                        to={`/u/${result.username}`}
                        className="inline-flex h-9 items-center rounded-full px-3 text-sm font-bold text-cocoa-600 transition hover:bg-cream-200/70 hover:text-cocoa-900"
                      >
                        {t('friends.viewProfile')}
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className={cn('grid grid-cols-1 gap-3 md:grid-cols-2')}>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-start gap-4 rounded-3xl border border-cream-200 bg-white/70 p-4">
          <Skeleton className="size-12 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
