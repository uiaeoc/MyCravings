import { AlertTriangle, Clock, Compass, RefreshCw, Search, SearchX, TrendingUp, UtensilsCrossed, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProductCard, ProductGridSkeleton } from '@/components/products/ProductCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { useCategories } from '@/contexts/CategoriesContext';
import { useProducts } from '@/hooks/useProducts';
import { categoryTint, resolveCategoryIcon } from '@/lib/constants';
import { localizedName } from '@/lib/localize';
import { matchesQuery, sortProducts, type BasicSort } from '@/lib/products';
import { cn } from '@/lib/utils';

export function DiscoverPage() {
  const { t, i18n } = useTranslation();
  const { products, loading, error, refresh } = useProducts();
  const { categories, byId } = useCategories();
  const [searchParams, setSearchParams] = useSearchParams();

  const query = searchParams.get('q') ?? '';
  const categoryParam = searchParams.get('category') ?? '';
  const categoryId = categories.some((c) => c.id === categoryParam) ? categoryParam : '';
  const sort: BasicSort = searchParams.get('sort') === 'newest' ? 'newest' : 'popular';

  // Local input for instant typing feedback; URL stays the source of truth.
  const [input, setInput] = useState(query);
  useEffect(() => {
    setInput(query);
  }, [query]);

  const updateParams = (changes: { q?: string; category?: string; sort?: string }) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (!value) next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const available = useMemo(() => products.filter((p) => p.is_available), [products]);

  const filtered = useMemo(() => {
    const list = available.filter(
      (product) =>
        (!categoryId || product.category_id === categoryId) && matchesQuery(product, query),
    );
    return sortProducts(list, sort);
  }, [available, categoryId, query, sort]);

  const hasFilters = Boolean(query.trim() || categoryId);
  const activeCategory = categoryId ? byId(categoryId) : undefined;
  const lang = i18n.language;

  return (
    <div>
      <PageHeader title={t('nav.discover')} subtitle={t('home.heroSubtitle')} icon={Compass} />

      {/* ── Search + filters ── */}
      <section className="mb-6 space-y-4 rounded-4xl border border-cream-200 bg-white/75 p-4 shadow-soft sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            containerClassName="flex-1"
            startIcon={<Search />}
            placeholder={`${t('common.search')}…`}
            aria-label={t('common.search')}
            value={input}
            onChange={(event) => {
              const value = event.target.value;
              setInput(value);
              updateParams({ q: value.trim() ? value : '' });
            }}
            endAdornment={
              input ? (
                <button
                  type="button"
                  onClick={() => {
                    setInput('');
                    updateParams({ q: '' });
                  }}
                  aria-label={t('common.clear')}
                  className="grid size-9 place-items-center rounded-xl text-cocoa-400 transition hover:bg-cream-100 hover:text-cocoa-800"
                >
                  <X className="size-4" aria-hidden />
                </button>
              ) : undefined
            }
          />

          <div
            role="group"
            aria-label={t('products.sortBy')}
            className="inline-flex shrink-0 items-center gap-1 self-start rounded-2xl border border-cream-200 bg-cream-200/60 p-1 lg:self-auto"
          >
            {(
              [
                { key: 'popular', label: t('products.sortMostPopular'), icon: TrendingUp },
                { key: 'newest', label: t('products.sortRecentlyAdded'), icon: Clock },
              ] as const
            ).map((option) => {
              const active = sort === option.key;
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateParams({ sort: option.key === 'popular' ? '' : option.key })}
                  className={cn(
                    'inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[13px] font-bold transition',
                    active ? 'bg-white text-cocoa-900 shadow-soft' : 'text-cocoa-500 hover:text-cocoa-800',
                  )}
                >
                  <option.icon className={cn('size-4', active && 'text-tangerine-600')} aria-hidden />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category chips */}
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5" role="group" aria-label={t('admin.products.colCategory')}>
          <button
            type="button"
            aria-pressed={!categoryId}
            onClick={() => updateParams({ category: '' })}
            className={cn(
              'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-bold transition',
              !categoryId
                ? 'border-cocoa-900 bg-cocoa-900 text-cream-50 shadow-soft'
                : 'border-cream-200 bg-white/80 text-cocoa-600 hover:border-cream-300 hover:text-cocoa-900',
            )}
          >
            {t('common.all')}
          </button>
          {categories.map((category) => {
            const Icon = resolveCategoryIcon(category.icon);
            const tint = categoryTint(category.icon);
            const active = categoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                aria-pressed={active}
                onClick={() => updateParams({ category: active ? '' : category.id })}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-bold transition',
                  active
                    ? 'border-tangerine-500 bg-tangerine-600 text-white shadow-soft'
                    : 'border-cream-200 bg-white/80 text-cocoa-600 hover:border-cream-300 hover:text-cocoa-900',
                )}
              >
                <span
                  className={cn(
                    'grid size-6 place-items-center rounded-full',
                    active ? 'bg-white/20 text-white' : [tint.bg, tint.text],
                  )}
                >
                  <Icon className="size-3.5" aria-hidden />
                </span>
                {localizedName(category, lang)}
              </button>
            );
          })}
        </div>
      </section>

      {/* ── Results header ── */}
      {!loading && !error ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-sm font-extrabold text-cocoa-600" aria-live="polite">
            {activeCategory ? `${localizedName(activeCategory, lang)} · ` : ''}
            {t('products.found', { count: filtered.length })}
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setInput('');
                updateParams({ q: '', category: '' });
              }}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-tangerine-700 underline-offset-2 hover:underline"
            >
              <X className="size-4" aria-hidden />
              {t('products.clearFilters')}
            </button>
          ) : null}
        </div>
      ) : null}

      {/* ── Grid ── */}
      {loading ? (
        <ProductGridSkeleton count={6} />
      ) : error ? (
        <EmptyState
          icon={AlertTriangle}
          tone="berry"
          title={t('products.loadErrorTitle')}
          body={t('products.loadErrorBody')}
          action={
            <Button variant="outline" startIcon={<RefreshCw />} onClick={() => void refresh()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : available.length === 0 ? (
        <EmptyState icon={UtensilsCrossed} tone="orange" title={t('products.noProductsTitle')} body={t('products.noProductsBody')} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={SearchX}
          tone="honey"
          title={t('products.noResultsTitle')}
          body={t('products.noResultsBody')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setInput('');
                updateParams({ q: '', category: '' });
              }}
            >
              {t('products.clearFilters')}
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
