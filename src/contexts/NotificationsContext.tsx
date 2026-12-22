import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useToast, type ToastAction } from '@/contexts/ToastContext';
import { emitDataChanged } from '@/lib/events';
import { getErrorMessage } from '@/lib/errors';
import { asRecord, describeNotification } from '@/lib/notify';
import { supabase } from '@/lib/supabase';
import type { AppNotification } from '@/types/database';

interface NotificationsContextValue {
  notifications: AppNotification[];
  loading: boolean;
  error: boolean;
  unreadCount: number;
  /** Pending incoming friend requests — used to show Accept/Decline only while still valid. */
  pendingRequestIds: Set<string>;
  /** Pending received carts — same idea. */
  pendingCartIds: Set<string>;
  refresh: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  refreshPending: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

const EMPTY_SET: Set<string> = new Set();

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user, refreshProfile } = useAuth();
  const { toast } = useToast();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const userId = user?.id ?? null;

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const notificationsRef = useRef<AppNotification[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [pendingRequestIds, setPendingRequestIds] = useState<Set<string>>(EMPTY_SET);
  const [pendingCartIds, setPendingCartIds] = useState<Set<string>>(EMPTY_SET);

  const commitNotifications = useCallback((updater: (prev: AppNotification[]) => AppNotification[]) => {
    const next = updater(notificationsRef.current);
    notificationsRef.current = next;
    setNotifications(next);
  }, []);

  const refreshPending = useCallback(async () => {
    const uid = user?.id;
    if (!uid) return;
    const [reqRes, cartRes] = await Promise.all([
      supabase.rpc('list_friend_requests'),
      supabase.rpc('list_my_carts', { p_role: 'received' }),
    ]);
    if (!reqRes.error && reqRes.data) {
      setPendingRequestIds(
        new Set(reqRes.data.filter((r) => r.direction === 'incoming').map((r) => r.id)),
      );
    }
    if (!cartRes.error && cartRes.data) {
      setPendingCartIds(new Set(cartRes.data.filter((c) => c.status === 'pending').map((c) => c.id)));
    }
  }, [user?.id]);

  const refresh = useCallback(async () => {
    const uid = user?.id;
    if (!uid) return;
    const [listRes] = await Promise.all([
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(100),
      refreshPending(),
    ]);
    if (listRes.error || !listRes.data) {
      setError(true);
      return;
    }
    setError(false);
    for (const row of listRes.data) seenIdsRef.current.add(row.id);
    commitNotifications(() => listRes.data ?? []);
  }, [commitNotifications, refreshPending, user?.id]);

  // Load the notification centre whenever the signed-in user changes.
  useEffect(() => {
    seenIdsRef.current = new Set();
    commitNotifications(() => []);
    setPendingRequestIds(EMPTY_SET);
    setPendingCartIds(EMPTY_SET);
    setError(false);
    if (!userId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void refresh().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId, refresh, commitNotifications]);

  // Keep the actionable-notification sets fresh after actions happen elsewhere.
  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const scopes = (event as CustomEvent<{ scopes?: string[] }>).detail?.scopes ?? [];
      if (scopes.includes('friends') || scopes.includes('carts')) void refreshPending();
    };
    window.addEventListener('mc:data-changed', onDataChanged);
    return () => window.removeEventListener('mc:data-changed', onDataChanged);
  }, [refreshPending]);

  const markRead = useCallback(
    async (id: string) => {
      const uid = user?.id;
      if (!uid) return;
      const prev = notificationsRef.current.find((n) => n.id === id);
      if (!prev || prev.read_at) return;
      const readAt = new Date().toISOString();
      commitNotifications((list) => list.map((n) => (n.id === id ? { ...n, read_at: readAt } : n)));
      const { error: err } = await supabase
        .from('notifications')
        .update({ read_at: readAt })
        .eq('id', id)
        .eq('user_id', uid);
      if (err) {
        commitNotifications((list) => list.map((n) => (n.id === id ? { ...n, read_at: null } : n)));
        toast.error(getErrorMessage(err, t));
      }
    },
    [commitNotifications, t, toast, user?.id],
  );

  const markAllRead = useCallback(async () => {
    const uid = user?.id;
    if (!uid) return;
    const snapshot = notificationsRef.current;
    const hasUnread = snapshot.some((n) => !n.read_at);
    if (!hasUnread) return;
    const readAt = new Date().toISOString();
    commitNotifications((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: readAt })));
    const { error: err } = await supabase
      .from('notifications')
      .update({ read_at: readAt })
      .eq('user_id', uid)
      .is('read_at', null);
    if (err) {
      const unreadIds = new Set(snapshot.filter((n) => !n.read_at).map((n) => n.id));
      commitNotifications((list) => list.map((n) => (unreadIds.has(n.id) ? { ...n, read_at: null } : n)));
      toast.error(getErrorMessage(err, t));
    }
  }, [commitNotifications, t, toast, user?.id]);

  // ── Realtime: incoming notifications + cart changes ──────────────────
  const handleIncoming = useCallback(
    (row: AppNotification) => {
      const translate = t;
      const lang = i18n.language;
      if (!row?.id || seenIdsRef.current.has(row.id)) return;
      seenIdsRef.current.add(row.id);
      commitNotifications((prev) => [row, ...prev].slice(0, 100));

      if (row.type === 'friend_request' || row.type === 'friend_accepted') emitDataChanged('friends');
      if (
        row.type === 'cart_received' ||
        row.type === 'cart_accepted' ||
        row.type === 'cart_declined' ||
        row.type === 'cart_completed'
      ) {
        emitDataChanged('carts');
      }
      emitDataChanged('activity');
      if (row.type === 'account_status') void refreshProfile();
      void refreshPending();

      const view = describeNotification(row, translate, lang);
      const actor = view.actorUsername ?? '';
      const actions: ToastAction[] = [];

      if (row.type === 'friend_request' && view.requestId) {
        const requestId = view.requestId;
        actions.push(
          {
            label: translate('friends.accept'),
            onClick: async () => {
              const { error: err } = await supabase.rpc('respond_friend_request', {
                p_request_id: requestId,
                p_accept: true,
              });
              if (err) {
                toast.error(getErrorMessage(err, translate));
                throw err;
              }
              toast.success(translate('friends.requestAccepted', { username: actor }));
              void markRead(row.id);
              emitDataChanged('friends', 'activity');
              void refreshPending();
            },
          },
          {
            label: translate('friends.decline'),
            variant: 'ghost',
            onClick: async () => {
              const { error: err } = await supabase.rpc('respond_friend_request', {
                p_request_id: requestId,
                p_accept: false,
              });
              if (err) {
                toast.error(getErrorMessage(err, translate));
                throw err;
              }
              toast.info(translate('friends.requestDeclined'));
              void markRead(row.id);
              emitDataChanged('friends', 'activity');
              void refreshPending();
            },
          },
        );
      }

      if (row.type === 'cart_received' && view.cartId) {
        const cartId = view.cartId;
        actions.push(
          {
            label: translate('carts.accept'),
            onClick: async () => {
              const { error: err } = await supabase.rpc('respond_cart', { p_cart_id: cartId, p_accept: true });
              if (err) {
                toast.error(getErrorMessage(err, translate));
                throw err;
              }
              toast.success(translate('carts.acceptedToast', { username: actor }));
              void markRead(row.id);
              emitDataChanged('carts', 'activity');
              void refreshPending();
            },
          },
          {
            label: translate('carts.decline'),
            variant: 'ghost',
            onClick: async () => {
              const { error: err } = await supabase.rpc('respond_cart', { p_cart_id: cartId, p_accept: false });
              if (err) {
                toast.error(getErrorMessage(err, translate));
                throw err;
              }
              toast.info(translate('carts.declinedToast'));
              void markRead(row.id);
              emitDataChanged('carts', 'activity');
              void refreshPending();
            },
          },
        );
      }

      const data = asRecord(row.data);
      let description = view.detail ?? undefined;
      if (row.type === 'cart_received' && actor) {
        description = translate('carts.sentHint', { username: actor });
      }
      if (row.type === 'account_status') {
        description = data.is_disabled === true ? undefined : description;
      }

      toast({
        title: view.text,
        description,
        variant: 'notification',
        actions: actions.length > 0 ? actions : undefined,
        onClick: view.link ? () => navigate(view.link as string) : undefined,
      });
    },
    [commitNotifications, i18n, markRead, navigate, refreshPending, refreshProfile, t, toast],
  );

  useEffect(() => {
    if (!userId) return;
    let cartTimer: number | undefined;

    const onCartChange = () => {
      window.clearTimeout(cartTimer);
      cartTimer = window.setTimeout(() => emitDataChanged('carts', 'activity'), 250);
    };

    const channel = supabase
      .channel(`mc-user-${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload) => {
          handleIncoming(payload.new as AppNotification);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'carts', filter: `recipient_id=eq.${userId}` },
        onCartChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'carts', filter: `sender_id=eq.${userId}` },
        onCartChange,
      )
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`[realtime] channel ${status} for user ${userId}`);
        }
      });

    return () => {
      window.clearTimeout(cartTimer);
      void supabase.removeChannel(channel);
    };
  }, [handleIncoming, userId]);

  const unreadCount = useMemo(() => notifications.reduce((sum, n) => sum + (n.read_at ? 0 : 1), 0), [notifications]);

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      loading,
      error,
      unreadCount,
      pendingRequestIds,
      pendingCartIds,
      refresh,
      markRead,
      markAllRead,
      refreshPending,
    }),
    [
      notifications,
      loading,
      error,
      unreadCount,
      pendingRequestIds,
      pendingCartIds,
      refresh,
      markRead,
      markAllRead,
      refreshPending,
    ],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsContextValue {
  const ctx = useContext(NotificationsContext);
  if (!ctx) throw new Error('useNotifications must be used inside <NotificationsProvider>');
  return ctx;
}
