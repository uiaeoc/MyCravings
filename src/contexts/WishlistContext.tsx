import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { emitDataChanged } from '@/lib/events';
import { getErrorMessage, isUniqueViolation } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { Product, WishlistRow } from '@/types/database';

interface WishlistContextValue {
  rows: WishlistRow[];
  ids: Set<string>;
  loading: boolean;
  error: boolean;
  isWishlisted: (productId: string) => boolean;
  /** Adds or removes the product for the signed-in user. Shows its own toast. */
  toggle: (product: Product) => Promise<void>;
  refresh: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();
  const userId = user?.id ?? null;
  const [rows, setRows] = useState<WishlistRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    if (!userId) {
      setRows([]);
      return;
    }
    const { data, error: err } = await supabase
      .from('wishlists')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (err || !data) {
      setError(true);
      return;
    }
    setError(false);
    setRows(data);
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      setRows([]);
      setError(false);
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
  }, [userId, refresh]);

  const toggle = useCallback(
    async (product: Product) => {
      if (!userId) return;
      const exists = rows.some((r) => r.product_id === product.id);

      if (exists) {
        const snapshot = rows;
        setRows((prev) => prev.filter((r) => r.product_id !== product.id));
        const { error: err } = await supabase
          .from('wishlists')
          .delete()
          .eq('user_id', userId)
          .eq('product_id', product.id);
        if (err) {
          setRows(snapshot);
          toast.error(getErrorMessage(err, t));
          return;
        }
        toast.success(t('products.wishlistRemoved'));
        emitDataChanged('wishlist');
        return;
      }

      if (!product.is_available) {
        toast.error(t('products.unavailableToast'));
        return;
      }

      const snapshot = rows;
      const optimistic: WishlistRow = {
        user_id: userId,
        product_id: product.id,
        created_at: new Date().toISOString(),
      };
      setRows((prev) => [optimistic, ...prev.filter((r) => r.product_id !== product.id)]);

      const { error: err } = await supabase.from('wishlists').insert({ user_id: userId, product_id: product.id });
      if (err) {
        if (isUniqueViolation(err)) {
          // Already saved from another tab — keep the optimistic row.
          toast.info(t('products.wishlistAdded'));
        } else {
          setRows(snapshot);
          toast.error(getErrorMessage(err, t));
          return;
        }
      } else {
        toast.success(t('products.wishlistAdded'));
      }
      emitDataChanged('wishlist');
    },
    [rows, t, toast, userId],
  );

  const value = useMemo<WishlistContextValue>(() => {
    const idSet = new Set(rows.map((r) => r.product_id));
    return {
      rows,
      ids: idSet,
      loading,
      error,
      isWishlisted: (productId: string) => idSet.has(productId),
      toggle,
      refresh,
    };
  }, [rows, loading, error, toggle, refresh]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside <WishlistProvider>');
  return ctx;
}
