import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { supabase } from '@/lib/supabase';

/**
 * Product ids that ever appeared in carts the user sent (real cart history).
 * Used together with the wishlist and the current cart builder to rank
 * "Recommended For You".
 */
export function useCartHistoryIds(): Set<string> {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [ids, setIds] = useState<Set<string>>(new Set());
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const scopes = (event as CustomEvent<{ scopes?: string[] }>).detail?.scopes ?? [];
      if (scopes.includes('carts')) setVersion((v) => v + 1);
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, []);

  useEffect(() => {
    if (!uid) {
      setIds(new Set());
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data: carts } = await supabase
        .from('carts')
        .select('id')
        .eq('sender_id', uid)
        .order('created_at', { ascending: false })
        .limit(100);
      const cartIds = (carts ?? []).map((c) => c.id);
      if (cartIds.length === 0) {
        if (!cancelled) setIds(new Set());
        return;
      }
      const { data: items } = await supabase.from('cart_items').select('product_id').in('cart_id', cartIds);
      if (!cancelled) setIds(new Set((items ?? []).map((i) => i.product_id)));
    })();
    return () => {
      cancelled = true;
    };
  }, [uid, version]);

  return ids;
}
