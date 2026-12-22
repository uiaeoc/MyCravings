import { Heart, Minus, Plus, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ProductImage } from '@/components/products/ProductImage';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { useCategories } from '@/contexts/CategoriesContext';
import { useWishlist } from '@/contexts/WishlistContext';
import { categoryTint, resolveCategoryIcon } from '@/lib/constants';
import { localizedDescription, localizedName } from '@/lib/localize';
import { cn, formatPrice } from '@/lib/utils';
import type { Product } from '@/types/database';

export function ProductCard({
  product,
  showWhenUnavailable = false,
  className,
}: {
  product: Product;
  /** Wishlist & history views keep showing unavailable products (with a badge). */
  showWhenUnavailable?: boolean;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const { profile } = useAuth();
  const { add, setQty, qtyOf } = useCart();
  const { isWishlisted, toggle } = useWishlist();
  const { byId } = useCategories();

  const lang = i18n.language;
  const name = localizedName(product, lang);
  const description = localizedDescription(product, lang);
  const category = byId(product.category_id);
  const wishlisted = isWishlisted(product.id);
  const qty = qtyOf(product.id);
  const restricted = Boolean(profile?.is_restricted);
  const unavailable = !product.is_available;

  if (unavailable && !showWhenUnavailable) return null;

  const CategoryIcon = category ? resolveCategoryIcon(category.icon) : null;
  const tint = category ? categoryTint(category.icon) : null;

  return (
    <article
      className={cn(
        'group relative flex animate-fade-up flex-col rounded-3xl border border-cream-200/80 bg-white/90 p-3 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift',
        unavailable && 'opacity-85',
        className,
      )}
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-cream-200">
        <ProductImage
          src={product.image_url}
          alt={t('products.imageAlt', { name })}
          className={cn(
            'size-full object-cover transition-transform duration-500 group-hover:scale-[1.05]',
            unavailable && 'grayscale',
          )}
        />

        {category && CategoryIcon && tint ? (
          <span
            className={cn(
              'absolute start-2.5 top-2.5 inline-flex max-w-[60%] items-center gap-1 truncate rounded-full px-2.5 py-1 text-[11px] font-extrabold shadow-soft',
              tint.bg,
              tint.text,
            )}
          >
            <CategoryIcon className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{localizedName(category, lang)}</span>
          </span>
        ) : null}

        <button
          type="button"
          onClick={() => void toggle(product)}
          disabled={unavailable && !wishlisted}
          aria-pressed={wishlisted}
          aria-label={wishlisted ? t('products.removeFromWishlist') : t('products.addToWishlist')}
          title={wishlisted ? t('products.removeFromWishlist') : t('products.addToWishlist')}
          className={cn(
            'absolute end-2.5 top-2.5 grid size-9 place-items-center rounded-full bg-white/95 shadow-soft transition hover:scale-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100',
            wishlisted ? 'text-berry-500' : 'text-cocoa-400 hover:text-berry-500',
          )}
        >
          <Heart
            className={cn('size-[18px] transition-transform', wishlisted && 'animate-pop fill-current')}
            aria-hidden
          />
        </button>

        {unavailable ? (
          <span className="absolute inset-x-0 bottom-0 bg-cocoa-900/80 py-1.5 text-center text-xs font-extrabold text-cream-50">
            {t('products.unavailable')}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col px-1 pb-1 pt-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-display text-[17px] font-semibold leading-snug text-cocoa-900">{name}</h3>
          {product.price !== null ? (
            <span
              dir="ltr"
              className="shrink-0 whitespace-nowrap pt-0.5 font-display text-[16px] font-bold text-tangerine-700"
            >
              {formatPrice(product.price, product.currency, lang)}
            </span>
          ) : null}
        </div>

        <p className="mt-1 line-clamp-2 min-h-[2.6em] text-sm leading-relaxed text-cocoa-500">
          {description || '\u00A0'}
        </p>

        <div className="mt-2.5 flex min-h-5 items-center">
          {product.add_count > 0 ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cocoa-400">
              <TrendingUp className="size-3.5 text-tangerine-500" aria-hidden />
              {t('products.addedTimes', { count: product.add_count })}
            </span>
          ) : null}
        </div>

        <div className="mt-2">
          {qty > 0 ? (
            <div className="flex h-11 items-center justify-between rounded-full border border-tangerine-200 bg-tangerine-50 px-1.5">
              <button
                type="button"
                onClick={() => setQty(product.id, qty - 1)}
                aria-label={qty === 1 ? t('products.removeFromCart') : t('products.decrement')}
                className="grid size-8 place-items-center rounded-full bg-white text-tangerine-700 shadow-soft transition hover:bg-tangerine-100 active:scale-95"
              >
                <Minus className="size-4" aria-hidden />
              </button>
              <span
                className="flex-1 text-center text-sm font-extrabold text-tangerine-800"
                aria-live="polite"
                title={t('cart.itemsCount', { count: qty })}
              >
                {qty}
              </span>
              <button
                type="button"
                onClick={() => add(product)}
                disabled={restricted}
                aria-label={t('products.increment')}
                title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : t('products.increment')}
                className="grid size-8 place-items-center rounded-full bg-tangerine-600 text-white shadow-soft transition hover:bg-tangerine-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plus className="size-4" aria-hidden />
              </button>
            </div>
          ) : (
            <Button
              fullWidth
              onClick={() => add(product)}
              disabled={restricted || unavailable}
              startIcon={<Plus />}
              title={restricted ? t('errors.codes.ACCOUNT_RESTRICTED') : undefined}
            >
              {t('products.addToCart')}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="rounded-3xl border border-cream-200/80 bg-white/80 p-3 shadow-soft">
      <Skeleton className="aspect-[4/3] w-full rounded-2xl" />
      <div className="px-1 pb-1 pt-3.5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-14" />
        </div>
        <Skeleton className="mt-2.5 h-3.5 w-full" />
        <Skeleton className="mt-1.5 h-3.5 w-3/4" />
        <Skeleton className="mt-4 h-11 w-full rounded-full" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: count }).map((_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
  );
}
