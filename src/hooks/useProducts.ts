import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import type { Product } from '@/types/database';

function randomChannelSuffix(): string {
  return Math.random().toString(36).slice(2, 10);
}

/**
 * Loads the whole catalog (products stay readable for every active account,
 * including unavailable ones which the UI filters where appropriate) and keeps
 * it fresh through Supabase Realtime.
 */
export function useProducts() {
  const { user } = useAuth();
  const uid = user?.id ?? null;
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false });
    if (err || !data) {
      setError(true);
      return;
    }
    setError(false);
    setProducts(data);
  }, []);

  useEffect(() => {
    if (!uid) {
      setProducts([]);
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
  }, [uid, refresh]);

  useEffect(() => {
    if (!uid) return;
    let timer: number | undefined;
    const channel = supabase
      .channel(`mc-products-${uid}-${randomChannelSuffix()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => void refresh(), 600);
      })
      .subscribe();

    return () => {
      window.clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [uid, refresh]);

  return { products, loading, error, refresh };
}

/** Fetches a specific set of products by id (used by the cart drawer). */
export function useProductMap(ids: string[]) {
  const key = [...ids].sort().join(',');
  const [map, setMap] = useState<Map<string, Product>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    if (!key) {
      setMap(new Map());
      setError(false);
      return;
    }
    const { data, error: err } = await supabase.from('products').select('*').in('id', key.split(','));
    if (err || !data) {
      setError(true);
      return;
    }
    setError(false);
    setMap(new Map(data.map((p) => [p.id, p])));
  }, [key]);

  useEffect(() => {
    let cancelled = false;
    if (!key) {
      setMap(new Map());
      setLoading(false);
      return;
    }
    setLoading(true);
    void refresh().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [key, refresh]);

  return { map, loading, error, refresh };
}
