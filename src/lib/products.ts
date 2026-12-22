import type { Product } from '@/types/database';

export type BasicSort = 'popular' | 'newest';

/** "Most Popular" = real interaction count (units added to sent carts). */
export function sortProducts(products: Product[], sort: BasicSort): Product[] {
  const list = [...products];
  if (sort === 'newest') {
    list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  } else {
    list.sort(
      (a, b) =>
        b.add_count - a.add_count ||
        b.wishlist_count - a.wishlist_count ||
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    );
  }
  return list;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Case-insensitive (and Arabic-normalised) search across both languages. */
export function matchesQuery(product: Product, query: string): boolean {
  const q = normalizeText(query);
  if (!q) return true;
  const haystack = normalizeText(
    [product.name_en, product.name_ar, product.description_en, product.description_ar].join(' '),
  );
  return q.split(' ').every((term) => haystack.includes(term));
}

export interface RecommendationResult {
  items: Product[];
  /** False when the user has no wishlist / cart history to learn from yet. */
  hasSignals: boolean;
}

/**
 * Rule-based recommendations:
 *   • every wishlist item's category gets +3 interest
 *   • every product ever sent in a cart gets +2 for its category
 *   • products already in the wishlist, the builder cart, or cart history are skipped
 *   • within the same interest level, real popularity (cart adds, wishlist saves) breaks ties
 */
export function recommendProducts(
  products: Product[],
  wishlistIds: Set<string>,
  cartProductIds: Set<string>,
): RecommendationResult {
  const byId = new Map(products.map((p) => [p.id, p]));
  const available = products.filter((p) => p.is_available);
  const categoryScore = new Map<string, number>();
  const excluded = new Set<string>();
  let signals = 0;

  for (const id of wishlistIds) {
    const product = byId.get(id);
    if (!product) continue;
    signals += 1;
    excluded.add(id);
    if (product.category_id) {
      categoryScore.set(product.category_id, (categoryScore.get(product.category_id) ?? 0) + 3);
    }
  }

  for (const id of cartProductIds) {
    const product = byId.get(id);
    if (!product) continue;
    signals += 1;
    excluded.add(id);
    if (product.category_id) {
      categoryScore.set(product.category_id, (categoryScore.get(product.category_id) ?? 0) + 2);
    }
  }

  const scored = available
    .filter((p) => !excluded.has(p.id))
    .map((product) => {
      const interest = product.category_id ? (categoryScore.get(product.category_id) ?? 0) : 0;
      const score =
        interest * 100 +
        Math.min(product.add_count, 100) * 1.2 +
        Math.min(product.wishlist_count, 100) * 0.8;
      return { product, score, interest };
    });

  scored.sort((a, b) => {
    if (b.interest !== a.interest) return b.interest - a.interest;
    if (b.score !== a.score) return b.score - a.score;
    return new Date(b.product.created_at).getTime() - new Date(a.product.created_at).getTime();
  });

  return { items: scored.map((entry) => entry.product), hasSignals: signals > 0 };
}
