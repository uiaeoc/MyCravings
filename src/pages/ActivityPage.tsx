import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronRight,
  Clock,
  History,
  PartyPopper,
  RefreshCw,
  Send,
  ShieldAlert,
  ShoppingBag,
  UserCheck,
  UserPlus,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { Tabs, type TabItem } from '@/components/ui/Tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useToast } from '@/contexts/ToastContext';
import { getErrorMessage } from '@/lib/errors';
import { DATA_CHANGED_EVENT, emitDataChanged } from '@/lib/events';
import {
  activityLink,
  asRecord,
  describeActivity,
  describeNotification,
} from '@/lib/notify';
import { supabase } from '@/lib/supabase';
import { cn, timeAgo } from '@/lib/utils';
import type { ActivityLog, ActivityType, AppNotification, NotificationType } from '@/types/database';

type TabKey = 'notifications' | 'timeline';
type NoteFilter = 'all' | 'unread';

const NOTIFICATION_STYLE: Record<NotificationType, { icon: LucideIcon; bubble: string }> = {
  friend_request: { icon: UserPlus, bubble: 'bg-tangerine-100 text-tangerine-700' },
  friend_accepted: { icon: UserCheck, bubble: 'bg-sage-100 text-sage-700' },
  cart_received: { icon: ShoppingBag, bubble: 'bg-honey-100 text-honey-600' },
  cart_accepted: { icon: Check, bubble: 'bg-sage-100 text-sage-700' },
  cart_declined: { icon: X, bubble: 'bg-berry-100 text-berry-600' },
  cart_completed: { icon: PartyPopper, bubble: 'bg-sky-100 text-sky-700' },
  warning: { icon: AlertTriangle, bubble: 'bg-honey-100 text-honey-600' },
  account_status: { icon: ShieldAlert, bubble: 'bg-grape-100 text-grape-700' },
};

function logStyle(type: ActivityType): { icon: LucideIcon; bubble: string } {
  if (type.startsWith('friend')) return { icon: UserPlus, bubble: 'bg-tangerine-100 text-tangerine-700' };
  if (type === 'cart_accepted' || type === 'cart_responded_accepted') {
    return { icon: Check, bubble: 'bg-sage-100 text-sage-700' };
  }
  if (type === 'cart_declined' || type === 'cart_responded_declined') {
    return { icon: X, bubble: 'bg-berry-100 text-berry-600' };
  }
  if (type === 'cart_completed') return { icon: PartyPopper, bubble: 'bg-sky-100 text-sky-700' };
  return { icon: Send, bubble: 'bg-honey-100 text-honey-600' };
}

export function ActivityPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const lang = i18n.language;
  const [searchParams, setSearchParams] = useSearchParams();

  const tab: TabKey = searchParams.get('tab') === 'timeline' ? 'timeline' : 'notifications';
  const setTab = (next: TabKey) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'notifications') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  // ── Notifications ───────────────────────────────────────────────────
  const {
    notifications,
    loading: notesLoading,
    error: notesError,
    unreadCount,
    pendingRequestIds,
    pendingCartIds,
    refresh: refreshNotes,
    markRead,
    markAllRead,
    refreshPending,
  } = useNotifications();
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const visibleNotes = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read_at) : notifications),
    [filter, notifications],
  );

  const handleMarkAll = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllRead();
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationAction = async (
    key: string,
    notification: AppNotification,
    run: () => Promise<void>,
  ) => {
    if (actionBusy) return;
    setActionBusy(key);
    try {
      await run();
      if (!notification.read_at) void markRead(notification.id);
    } finally {
      setActionBusy(null);
    }
  };

  // ── Timeline ────────────────────────────────────────────────────────
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState(false);
  const uid = user?.id ?? null;

  const loadLogs = useCallback(async () => {
    if (!uid) return;
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error || !data) {
      setLogsError(true);
      return;
    }
    setLogsError(false);
    setLogs(data);
  }, [uid]);

  useEffect(() => {
    if (tab !== 'timeline') return;
    let cancelled = false;
    setLogsLoading(true);
    void loadLogs().finally(() => {
      if (!cancelled) setLogsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [tab, loadLogs]);

  // New notifications emit "activity", so the timeline stays current while open.
  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const scopes = (event as CustomEvent<{ scopes?: string[] }>).detail?.scopes ?? [];
      if (scopes.includes('activity') && tab === 'timeline') void loadLogs();
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [tab, loadLogs]);

  const tabs: Array<TabItem<TabKey>> = [
    { key: 'notifications', label: t('activity.tabs.notifications'), icon: Bell, count: unreadCount, countTone: 'berry' },
    { key: 'timeline', label: t('activity.tabs.timeline'), icon: History },
  ];

  return (
    <div>
      <PageHeader
        title={t('activity.title')}
        subtitle={t('activity.subtitle')}
        icon={Bell}
        actions={
          unreadCount > 0 ? (
            <Badge tone="berry" icon={<Bell className="fill-current" />}>
              {t('activity.unread', { count: unreadCount })}
            </Badge>
          ) : undefined
        }
      />

      <Tabs items={tabs} value={tab} onChange={setTab} ariaLabel={t('activity.title')} className="mb-6" stretch />

      {/* ── Notifications tab ── */}
      {tab === 'notifications' ? (
        <section aria-label={t('activity.tabs.notifications')}>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label={t('activity.filterAll')}
              className="inline-flex w-fit items-center gap-1 rounded-2xl border border-cream-200 bg-cream-200/60 p-1"
            >
              <button
                type="button"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold transition',
                  filter === 'all' ? 'bg-white text-cocoa-900 shadow-soft' : 'text-cocoa-500 hover:text-cocoa-800',
                )}
              >
                {t('activity.filterAll')}
                <span className="text-xs font-extrabold text-cocoa-400">{notifications.length}</span>
              </button>
              <button
                type="button"
                aria-pressed={filter === 'unread'}
                onClick={() => setFilter('unread')}
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold transition',
                  filter === 'unread' ? 'bg-white text-cocoa-900 shadow-soft' : 'text-cocoa-500 hover:text-cocoa-800',
                )}
              >
                {t('activity.filterUnread')}
                <span
                  className={cn(
                    'grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-extrabold leading-none',
                    unreadCount > 0 ? 'bg-berry-500 text-white' : 'bg-cream-200 text-cocoa-500',
                  )}
                >
                  {unreadCount}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                startIcon={<CheckCheck />}
                loading={markingAll}
                disabled={unreadCount === 0 || markingAll}
                onClick={() => void handleMarkAll()}
              >
                {t('activity.markAllRead')}
              </Button>
            </div>
          </div>

          {notesLoading ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-start gap-3 rounded-3xl border border-cream-200 bg-white/70 p-4">
                  <Skeleton className="size-10 rounded-2xl" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              ))}
            </div>
          ) : notesError ? (
            <EmptyState
              icon={AlertTriangle}
              tone="berry"
              title={t('common.error')}
              body={t('activity.loadError')}
              action={
                <Button variant="outline" startIcon={<RefreshCw />} onClick={() => void refreshNotes()}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : visibleNotes.length === 0 ? (
            filter === 'unread' ? (
              <EmptyState
                icon={CheckCheck}
                tone="sage"
                title={t('activity.unreadEmptyTitle')}
                body={t('activity.unreadEmptyBody')}
                action={
                  notifications.length > 0 ? (
                    <Button variant="outline" onClick={() => setFilter('all')}>
                      {t('activity.filterAll')}
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <EmptyState icon={BellOff} tone="cream" title={t('activity.notificationsEmptyTitle')} body={t('activity.notificationsEmptyBody')} />
            )
          ) : (
            <ul className="space-y-2.5">
              {visibleNotes.map((notification) => {
                const view = describeNotification(notification, t, lang);
                const style = NOTIFICATION_STYLE[notification.type] ?? NOTIFICATION_STYLE.account_status;
                const Icon = style.icon;
                const unread = !notification.read_at;
                const isFriendAction =
                  notification.type === 'friend_request' && Boolean(view.requestId && pendingRequestIds.has(view.requestId));
                const isCartAction =
                  notification.type === 'cart_received' && Boolean(view.cartId && pendingCartIds.has(view.cartId));
                const data = asRecord(notification.data);

                return (
                  <li
                    key={notification.id}
                    className={cn(
                      'animate-fade-up rounded-3xl border p-4 transition',
                      unread
                        ? 'border-tangerine-200 bg-white shadow-soft'
                        : 'border-cream-200 bg-white/60',
                    )}
                  >
                    <div className="flex items-start gap-3.5">
                      <span className={cn('relative grid size-10 shrink-0 place-items-center rounded-2xl', style.bubble)}>
                        <Icon className="size-5" aria-hidden />
                        {unread ? (
                          <span
                            className="absolute -end-0.5 -top-0.5 size-3 rounded-full bg-berry-500 ring-2 ring-white"
                            aria-label={t('activity.filterUnread')}
                          />
                        ) : null}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className={cn('text-[15px] leading-relaxed', unread ? 'font-bold text-cocoa-900' : 'font-semibold text-cocoa-600')}>
                          {view.text}
                        </p>
                        {view.detail ? (
                          <p className="mt-2 rounded-2xl bg-cream-100 px-3.5 py-2.5 text-sm leading-relaxed text-cocoa-700" dir="auto">
                            {view.detail}
                          </p>
                        ) : null}
                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-cocoa-400">
                            <Clock className="size-3.5" aria-hidden />
                            {timeAgo(notification.created_at, lang)}
                          </span>

                          {view.link ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (unread) void markRead(notification.id);
                                navigate(view.link as string);
                              }}
                              className="inline-flex items-center gap-0.5 text-xs font-extrabold text-tangerine-700 underline-offset-2 hover:underline"
                            >
                              {notification.type === 'friend_request'
                                ? t('notifications.actions.viewRequests')
                                : notification.type === 'cart_received'
                                  ? t('notifications.actions.viewCart')
                                  : t('notifications.actions.view')}
                              <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden />
                            </button>
                          ) : null}

                          {unread ? (
                            <button
                              type="button"
                              onClick={() => void markRead(notification.id)}
                              className="inline-flex items-center gap-1 text-xs font-bold text-cocoa-500 underline-offset-2 hover:text-cocoa-900 hover:underline"
                            >
                              <Check className="size-3.5" aria-hidden />
                              {t('activity.markRead')}
                            </button>
                          ) : null}
                        </div>

                        {/* Inline actions while the request / cart is still pending */}
                        {isFriendAction && view.requestId ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              startIcon={<Check />}
                              loading={actionBusy === `accept-friend:${view.requestId}`}
                              disabled={actionBusy !== null && actionBusy !== `accept-friend:${view.requestId}`}
                              onClick={() =>
                                void handleNotificationAction(`accept-friend:${view.requestId}`, notification, async () => {
                                  const { error } = await supabase.rpc('respond_friend_request', {
                                    p_request_id: view.requestId as string,
                                    p_accept: true,
                                  });
                                  if (error) {
                                    toast.error(getErrorMessage(error, t));
                                    throw error;
                                  }
                                  toast.success(t('friends.requestAccepted', { username: view.actorUsername ?? '' }));
                                  emitDataChanged('friends', 'activity');
                                  await refreshPending();
                                })
                              }
                            >
                              {t('friends.accept')}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              startIcon={<X />}
                              loading={actionBusy === `decline-friend:${view.requestId}`}
                              disabled={actionBusy !== null && actionBusy !== `decline-friend:${view.requestId}`}
                              onClick={() =>
                                void handleNotificationAction(`decline-friend:${view.requestId}`, notification, async () => {
                                  const { error } = await supabase.rpc('respond_friend_request', {
                                    p_request_id: view.requestId as string,
                                    p_accept: false,
                                  });
                                  if (error) {
                                    toast.error(getErrorMessage(error, t));
                                    throw error;
                                  }
                                  toast.info(t('friends.requestDeclined'));
                                  emitDataChanged('friends', 'activity');
                                  await refreshPending();
                                })
                              }
                            >
                              {t('friends.decline')}
                            </Button>
                          </div>
                        ) : null}

                        {isCartAction && view.cartId ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              startIcon={<Check />}
                              loading={actionBusy === `accept-cart:${view.cartId}`}
                              disabled={actionBusy !== null && actionBusy !== `accept-cart:${view.cartId}`}
                              onClick={() =>
                                void handleNotificationAction(`accept-cart:${view.cartId}`, notification, async () => {
                                  const { error } = await supabase.rpc('respond_cart', {
                                    p_cart_id: view.cartId as string,
                                    p_accept: true,
                                  });
                                  if (error) {
                                    toast.error(getErrorMessage(error, t));
                                    throw error;
                                  }
                                  toast.success(t('carts.acceptedToast', { username: view.actorUsername ?? '' }));
                                  emitDataChanged('carts', 'activity');
                                  await refreshPending();
                                })
                              }
                            >
                              {t('carts.accept')}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              startIcon={<X />}
                              loading={actionBusy === `decline-cart:${view.cartId}`}
                              disabled={actionBusy !== null && actionBusy !== `decline-cart:${view.cartId}`}
                              onClick={() =>
                                void handleNotificationAction(`decline-cart:${view.cartId}`, notification, async () => {
                                  const { error } = await supabase.rpc('respond_cart', {
                                    p_cart_id: view.cartId as string,
                                    p_accept: false,
                                  });
                                  if (error) {
                                    toast.error(getErrorMessage(error, t));
                                    throw error;
                                  }
                                  toast.info(t('carts.declinedToast'));
                                  emitDataChanged('carts', 'activity');
                                  await refreshPending();
                                })
                              }
                            >
                              {t('carts.decline')}
                            </Button>
                          </div>
                        ) : null}

                        {/* Friend request accepted elsewhere: show a neutral hint instead of stale buttons */}
                        {notification.type === 'friend_request' && !isFriendAction && data.request_id && unread ? (
                          <p className="mt-2 text-xs font-bold text-cocoa-400">{t('friends.relation.friend')}</p>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* ── Timeline tab ── */}
      {tab === 'timeline' ? (
        <section aria-label={t('activity.tabs.timeline')}>
          {logsLoading && logs.length === 0 ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-start gap-3 rounded-3xl border border-cream-200 bg-white/70 p-4">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
              ))}
            </div>
          ) : logsError && logs.length === 0 ? (
            <EmptyState
              icon={AlertTriangle}
              tone="berry"
              title={t('common.error')}
              body={t('activity.loadError')}
              action={
                <Button variant="outline" startIcon={<RefreshCw />} onClick={() => void loadLogs()}>
                  {t('common.retry')}
                </Button>
              }
            />
          ) : logs.length === 0 ? (
            <EmptyState icon={History} tone="cream" title={t('activity.timelineEmptyTitle')} body={t('activity.timelineEmptyBody')} />
          ) : (
            <ol className="relative space-y-3 ps-2">
              {logs.map((log) => {
                const style = logStyle(log.type);
                const Icon = style.icon;
                const link = activityLink(log);
                return (
                  <li
                    key={log.id}
                    className="animate-fade-up relative flex items-start gap-3.5 rounded-3xl border border-cream-200 bg-white/75 p-4 shadow-soft"
                  >
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-2xl', style.bubble)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-bold leading-relaxed text-cocoa-800">
                        {describeActivity(log, uid, t)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-cocoa-400">
                          <Clock className="size-3.5" aria-hidden />
                          {timeAgo(log.created_at, lang)}
                        </span>
                        {link ? (
                          <button
                            type="button"
                            onClick={() => navigate(link)}
                            className="inline-flex items-center gap-0.5 text-xs font-extrabold text-tangerine-700 underline-offset-2 hover:underline"
                          >
                            {t('notifications.actions.view')}
                            <ChevronRight className="size-3.5 rtl:rotate-180" aria-hidden />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      ) : null}
    </div>
  );
}
