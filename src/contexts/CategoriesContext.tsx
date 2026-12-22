import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/lib/supabase';
import type { Category } from '@/types/database';

interface CategoriesContextValue {
  categories: Category[];
  loading: boolean;
  error: boolean;
  refresh: () => Promise<void>;
  byId: (id: string | null | undefined) => Category | undefined;
}

const CategoriesContext = createContext<CategoriesContextValue | null>(null);

export function CategoriesProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const userId = profile?.id ?? null;
  const disabled = profile?.is_disabled ?? false;
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refresh = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name_en', { ascending: true });
    if (err || !data) {
      setError(true);
      return;
    }
    setCategories(data);
    setError(false);
  }, []);

  useEffect(() => {
    if (!userId || disabled) {
      setCategories([]);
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
  }, [userId, disabled, refresh]);

  const value = useMemo<CategoriesContextValue>(() => {
    const map = new Map(categories.map((c) => [c.id, c]));
    return {
      categories,
      loading,
      error,
      refresh,
      byId: (id) => (id ? map.get(id) : undefined),
    };
  }, [categories, loading, error, refresh]);

  return <CategoriesContext.Provider value={value}>{children}</CategoriesContext.Provider>;
}

export function useCategories(): CategoriesContextValue {
  const ctx = useContext(CategoriesContext);
  if (!ctx) throw new Error('useCategories must be used inside <CategoriesProvider>');
  return ctx;
}
