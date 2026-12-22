import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { supabase } from '@/lib/supabase';

export interface SidebarBadges {
  /** Incoming pending friend requests. */
  friendRequests: number;
  /** Received carts still waiting for a reply. */
  pendingCarts: number;
  /** Saved wishlist items. */
  wishlist: number;
}

const INITIAL: SidebarBadges = { friendRequests: 0, pendingCarts: 0, wishlist: 0 };

/** Small counters for the sidebar; refreshed whenever social data changes. */
export function useSidebarBadges(): SidebarBadges {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [badges, setBadges] = useState<SidebarBadges>(INITIAL);

  const load = useCallback(async () => {
    if (!uid) {
      setBadges(INITIAL);
      return;
    }
    const [requestsRes, cartsRes, statsRes] = await Promise.all([
      supabase.rpc('list_friend_requests'),
      supabase.rpc('list_my_carts', { p_role: 'received' }),
      supabase.rpc('get_my_stats'),
    ]);
    if (requestsRes.error && cartsRes.error && statsRes.error) return;
    setBadges({
      friendRequests: (requestsRes.data ?? []).filter((r) => r.direction === 'incoming').length,
      pendingCarts: (cartsRes.data ?? []).filter((c) => c.status === 'pending').length,
      wishlist: statsRes.data?.wishlist_count ?? 0,
    });
  }, [uid]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const scopes = (event as CustomEvent<{ scopes?: string[] }>).detail?.scopes ?? [];
      if (scopes.some((s) => s === 'friends' || s === 'carts' || s === 'wishlist')) void load();
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [load]);

  return badges;
}
