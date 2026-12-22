import { AlertTriangle, Compass, Heart } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProductCard, ProductGridSkeleton } from '@/components/products/ProductCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useWishlist } from '@/contexts/WishlistContext';
import { supabase } from '@/lib/supabase';
import type { Product } from '@/types/database';

export function WishlistPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { rows, loading: wishLoading, error: wishError, refresh } = useWishlist();
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productsError, setProductsError] = useState(false);

  const idsKey = useMemo(() => rows.map((row) => row.product_id).join(','), [rows]);

  const loadProducts = useCallback(async () => {
    const ids = idsKey ? idsKey.split(',') : [];
    if (ids.length === 0) {
      setProducts([]);
      setProductsError(false);
      setProductsLoading(false);
      return;
    }
    setProductsLoading(true);
    const { data, error } = await supabase.from('products').select('*').in('id', ids);
    if (error || !data) {
      setProductsError(true);
    } else {
      setProductsError(false);
      setProducts(data);
    }
    setProductsLoading(false);
  }, [idsKey]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const ordered = useMemo(
    () => rows.map((row) => productMap.get(row.product_id)).filter((p): p is Product => Boolean(p)),
    [rows, productMap],
  );

  const loading = wishLoading || productsLoading;
  const hasError = wishError || productsError;

  return (
    <div>
      <PageHeader
        title={t('wishlist.title')}
        subtitle={t('wishlist.subtitle')}
        icon={Heart}
        actions={
          !loading && !hasError && rows.length > 0 ? (
            <Badge tone="berry" icon={<Heart className="fill-current" />}>
              {t('wishlist.count', { count: rows.length })}
            </Badge>
          ) : undefined
        }
      />

      {loading ? (
        <ProductGridSkeleton count={3} />
      ) : hasError ? (
        <EmptyState
          icon={AlertTriangle}
          tone="berry"
          title={t('common.error')}
          body={t('wishlist.loadError')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void refresh();
                void loadProducts();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Heart}
          tone="berry"
          title={t('wishlist.emptyTitle')}
          body={t('wishlist.emptyBody')}
          action={
            <Button startIcon={<Compass />} onClick={() => navigate('/discover')}>
              {t('wishlist.browse')}
            </Button>
          }
        />
      ) : ordered.length === 0 ? (
        <ProductGridSkeleton count={3} />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {ordered.map((product) => (
            <ProductCard key={product.id} product={product} showWhenUnavailable />
          ))}
        </div>
      )}
    </div>
  );
}
