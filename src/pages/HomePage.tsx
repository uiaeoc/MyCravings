import {
  AlertTriangle,
  CakeSlice,
  Clock,
  Cookie,
  CupSoda,
  Heart,
  Lollipop,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { ProductCard, ProductGridSkeleton } from '@/components/products/ProductCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { useCategories } from '@/contexts/CategoriesContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { useProducts } from '@/hooks/useProducts';
import { useCartHistoryIds } from '@/hooks/useRecommendationSignals';
import { resolveCategoryIcon } from '@/lib/constants';
import { localizedName } from '@/lib/localize';
import { recommendProducts, sortProducts, type BasicSort } from '@/lib/products';
import { cn } from '@/lib/utils';

type SortKey = 'popular' | 'newest' | 'recommended';

const SORT_OPTIONS: Array<{ key: SortKey; labelKey: string; hintKey: string; icon: typeof TrendingUp }> = [
  { key: 'popular', labelKey: 'products.sortMostPopular', hintKey: 'products.hintPopular', icon: TrendingUp },
  { key: 'newest', labelKey: 'products.sortRecentlyAdded', hintKey: 'products.hintNewest', icon: Clock },
  { key: 'recommended', labelKey: 'products.sortRecommended', hintKey: 'products.hintRecommended', icon: Sparkles },
];

function greetingKey(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'home.greetingMorning';
  if (hour < 18) return 'home.greetingAfternoon';
  return 'home.greetingEvening';
}

export function HomePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { products, loading, error, refresh } = useProducts();
  const { ids: wishlistIds } = useWishlist();
  const { lines: cartLines } = useCart();
  const { categories } = useCategories();
  const historyIds = useCartHistoryIds();
  const [sort, setSort] = useState<SortKey>('popular');

  const isAdmin = profile?.role === 'admin';
  const lang = i18n.language;
  const greetingName = profile?.username ?? '';

  const available = useMemo(() => products.filter((p) => p.is_available), [products]);

  const globalPopularityIds = useMemo(() => {
    const merged = new Set<string>(historyIds);
    for (const line of cartLines) merged.add(line.productId);
    return merged;
  }, [historyIds, cartLines]);

  const recommendation = useMemo(
    () => recommendProducts(products, wishlistIds, globalPopularityIds),
    [products, wishlistIds, globalPopularityIds],
  );

  const visible = useMemo(() => {
    if (sort === 'recommended') return recommendation.items;
    return sortProducts(available, sort as BasicSort);
  }, [sort, recommendation.items, available]);

  const activeOption = SORT_OPTIONS.find((option) => option.key === sort) ?? SORT_OPTIONS[0]!;
  const recommendedEmpty = sort === 'recommended' && (!recommendation.hasSignals || recommendation.items.length === 0);
  const showRecommendedFallback = sort === 'recommended' && recommendation.items.length === 0 && available.length === 0;

  return (
    <div className="space-y-7">
      {/* ── Greeting hero ── */}
      <section className="relative overflow-hidden rounded-4xl border border-cream-200 bg-gradient-to-br from-tangerine-100 via-cream-50 to-honey-100 p-6 shadow-soft sm:p-8">
        <div className="bg-dots-soft pointer-events-none absolute inset-0 opacity-50" aria-hidden />
        <div className="pointer-events-none absolute -end-10 -top-14 size-56 rounded-full bg-tangerine-200/50 blur-2xl" aria-hidden />

        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-extrabold text-tangerine-700 shadow-soft">
              <Heart className="size-3.5 fill-current" aria-hidden />
              {t('app.tagline')}
            </span>
            <h1 className="mt-3 text-[1.75rem] font-bold leading-tight text-cocoa-900 sm:text-4xl">
              {t(greetingKey(), { name: greetingName })}
            </h1>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-cocoa-600 sm:text-base">
              {t('home.heroSubtitle')}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <Button onClick={() => navigate('/discover')} startIcon={<Sparkles />}>
                {t('home.browseCravings')}
              </Button>
              <Button variant="outline" className="bg-white/80" onClick={() => navigate('/friends?tab=search')} startIcon={<Users />}>
                {t('home.findFriends')}
              </Button>
            </div>
          </div>

          {/* Decorative craving tiles */}
          <div className="relative hidden h-44 w-56 shrink-0 sm:block" aria-hidden>
            <span className="absolute start-2 top-2 grid size-24 animate-float place-items-center rounded-[1.75rem] bg-white text-tangerine-600 shadow-lift [animation-delay:-1s]">
              <Cookie className="size-11" />
            </span>
            <span className="absolute end-0 top-10 grid size-20 animate-float place-items-center rounded-3xl bg-tangerine-600 text-white shadow-glow [animation-delay:-3.2s]">
              <CupSoda className="size-9" />
            </span>
            <span className="absolute bottom-0 start-16 grid size-[4.5rem] animate-float place-items-center rounded-3xl bg-honey-400 text-cocoa-900 shadow-lift [animation-delay:-2.1s]">
              <CakeSlice className="size-8" />
            </span>
            <span className="absolute end-12 bottom-1 grid size-12 animate-float place-items-center rounded-2xl bg-berry-100 text-berry-600 shadow-soft [animation-delay:-4s]">
              <Lollipop className="size-6" />
            </span>
            <Send className="absolute -end-1 top-0 size-5 rotate-12 text-tangerine-400" />
          </div>
        </div>
      </section>

      {/* ── Category shortcuts ── */}
      {categories.length > 0 ? (
        <section aria-label={t('nav.discover')}>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {categories.map((category) => {
              const Icon = resolveCategoryIcon(category.icon);
              return (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => navigate(`/discover?category=${category.id}`)}
                  className="group inline-flex shrink-0 items-center gap-2 rounded-full border border-cream-200 bg-white/80 py-1.5 pe-4 ps-1.5 text-sm font-bold text-cocoa-700 shadow-soft transition hover:-translate-y-0.5 hover:border-tangerine-300 hover:text-cocoa-900"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-tangerine-100 text-tangerine-700 transition group-hover:bg-tangerine-600 group-hover:text-white">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  {localizedName(category, lang)}
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ── Products ── */}
      <section aria-labelledby="home-cravings-heading">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="home-cravings-heading" className="text-2xl font-semibold text-cocoa-900">
              {t('home.sectionTitle')}
            </h2>
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <div
              role="group"
              aria-label={t('products.sortBy')}
              className="no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-cream-200 bg-cream-200/60 p-1"
            >
              {SORT_OPTIONS.map((option) => {
                const active = option.key === sort;
                const Icon = option.icon;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSort(option.key)}
                    className={cn(
                      'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-[13px] font-bold transition-all duration-200',
                      active
                        ? 'bg-white text-cocoa-900 shadow-soft'
                        : 'text-cocoa-500 hover:bg-white/50 hover:text-cocoa-800',
                    )}
                  >
                    <Icon className={cn('size-4', active && 'text-tangerine-600')} aria-hidden />
                    {t(option.labelKey)}
                  </button>
                );
              })}
            </div>
            <p className="flex items-center gap-1.5 px-1 text-xs font-semibold text-cocoa-400">
              <activeOption.icon className="size-3.5 text-tangerine-500" aria-hidden />
              {t(activeOption.hintKey)}
            </p>
          </div>
        </div>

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
        ) : available.length === 0 && !(sort === 'recommended' && recommendation.hasSignals) ? (
          <div className="space-y-4">
            <EmptyState
              icon={UtensilsCrossed}
              tone="orange"
              title={t('home.emptyTitle')}
              body={isAdmin ? t('home.adminEmptyBody') : t('home.emptyBody')}
              action={
                isAdmin ? (
                  <Button startIcon={<ShieldCheck />} onClick={() => navigate('/admin/products')}>
                    {t('home.goAdmin')}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : showRecommendedFallback || recommendedEmpty ? (
          <EmptyState
            icon={Sparkles}
            tone="honey"
            title={t('home.recommendedEmptyTitle')}
            body={t('home.recommendedEmptyBody')}
            action={
              <Button
                variant="outline"
                startIcon={<TrendingUp />}
                onClick={() => setSort('popular')}
              >
                {t('home.showPopular')}
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={UtensilsCrossed} tone="orange" title={t('home.emptyTitle')} body={t('home.emptyBody')} />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        {isAdmin && !loading && !error && available.length > 0 ? (
          <p className="mt-5 text-center text-sm text-cocoa-400">
            <Link
              to="/admin/products"
              className="inline-flex items-center gap-1.5 font-bold text-cocoa-500 underline-offset-2 hover:text-tangerine-700 hover:underline"
            >
              <ShieldCheck className="size-4" aria-hidden />
              {t('home.goAdmin')}
            </Link>
          </p>
        ) : null}
      </section>
    </div>
  );
}
