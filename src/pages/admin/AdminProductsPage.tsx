import {
  AlertTriangle,
  EyeOff,
  PackageOpen,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProductFormModal } from '@/components/admin/ProductFormModal';
import { PageHeader } from '@/components/layout/PageHeader';
import { ProductImage } from '@/components/products/ProductImage';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCategories } from '@/contexts/CategoriesContext';
import { useToast } from '@/contexts/ToastContext';
import { useProducts } from '@/hooks/useProducts';
import { categoryTint, resolveCategoryIcon } from '@/lib/constants';
import { getErrorMessage, isForeignKeyViolation } from '@/lib/errors';
import { emitDataChanged } from '@/lib/events';
import { localizedDescription, localizedName } from '@/lib/localize';
import { matchesQuery } from '@/lib/products';
import { supabase } from '@/lib/supabase';
import { cn, formatPrice } from '@/lib/utils';
import type { Product } from '@/types/database';

type AvailabilityFilter = 'all' | 'available' | 'unavailable';

function CategoryChip({ product }: { product: Product }) {
  const { t, i18n } = useTranslation();
  const { byId } = useCategories();
  const category = byId(product.category_id);
  if (!category) {
    return <span className="text-[13px] font-semibold italic text-cocoa-400">{t('admin.products.uncategorized')}</span>;
  }
  const tint = categoryTint(category.icon);
  const Icon = resolveCategoryIcon(category.icon);
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-100 py-1 pe-2.5 ps-1 text-xs font-extrabold text-cocoa-700">
      <span className={cn('grid size-6 place-items-center rounded-full', tint.bg, tint.text)}>
        <Icon className="size-3.5" aria-hidden />
      </span>
      {localizedName(category, i18n.language)}
    </span>
  );
}

export function AdminProductsPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { products, loading, error, refresh } = useProducts();
  const { categories } = useCategories();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [availability, setAvailability] = useState<AvailabilityFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const filtered = useMemo(() => {
    const query = search.trim();
    return products.filter((product) => {
      if (query && !matchesQuery(product, query)) return false;
      if (categoryFilter === '__none__' && product.category_id) return false;
      if (categoryFilter && categoryFilter !== '__none__' && product.category_id !== categoryFilter) return false;
      if (availability === 'available' && !product.is_available) return false;
      if (availability === 'unavailable' && product.is_available) return false;
      return true;
    });
  }, [products, search, categoryFilter, availability]);

  const hasFilters = search.trim() !== '' || categoryFilter !== '' || availability !== 'all';

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setFormOpen(true);
  };

  const handleDelete = async () => {
    if (!deleting) return;
    const { error: deleteError } = await supabase.from('products').delete().eq('id', deleting.id);
    if (deleteError) {
      toast.error(
        isForeignKeyViolation(deleteError)
          ? t('admin.products.deleteInUse')
          : getErrorMessage(deleteError, t),
      );
      throw deleteError;
    }
    toast.success(t('admin.products.toasts.deleted'));
    emitDataChanged('products');
    await refresh();
  };

  const availabilityTabs: Array<{ key: AvailabilityFilter; label: string; count: number }> = [
    { key: 'all', label: t('admin.products.filterAll'), count: products.length },
    {
      key: 'available',
      label: t('admin.products.filterAvailable'),
      count: products.filter((product) => product.is_available).length,
    },
    {
      key: 'unavailable',
      label: t('admin.products.filterUnavailable'),
      count: products.filter((product) => !product.is_available).length,
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('admin.products.title')}
        subtitle={t('admin.products.subtitle')}
        icon={PackageOpen}
        actions={
          <>
            <Button
              variant="outline"
              size="icon"
              aria-label={t('common.refresh')}
              title={t('common.refresh')}
              loading={refreshing}
              onClick={() => void handleRefresh()}
            >
              {refreshing ? null : <RefreshCw className="size-4" aria-hidden />}
            </Button>
            <Button startIcon={<Plus />} onClick={openCreate}>
              {t('admin.products.add')}
            </Button>
          </>
        }
      />

      {/* ── Filters ── */}
      <div className="mb-5 space-y-3 rounded-4xl border border-cream-200 bg-white/80 p-4 shadow-soft">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_240px]">
          <Input
            placeholder={t('admin.products.searchPlaceholder')}
            aria-label={t('admin.products.searchPlaceholder')}
            startIcon={<Search />}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            endAdornment={
              search ? (
                <button
                  type="button"
                  aria-label={t('common.clear')}
                  onClick={() => setSearch('')}
                  className="grid size-9 place-items-center rounded-xl text-cocoa-400 transition hover:bg-cream-100 hover:text-cocoa-700"
                >
                  <X className="size-4" aria-hidden />
                </button>
              ) : undefined
            }
          />
          <Select
            aria-label={t('admin.products.colCategory')}
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
          >
            <option value="">{t('admin.products.allCategories')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {localizedName(category, lang)}
              </option>
            ))}
            <option value="__none__">{t('admin.products.uncategorized')}</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('admin.products.colStatus')}>
            {availabilityTabs.map((tab) => {
              const active = availability === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAvailability(tab.key)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition',
                    active
                      ? 'bg-cocoa-900 text-cream-50 shadow-soft'
                      : 'border border-cream-300 bg-white/70 text-cocoa-600 hover:bg-cream-100',
                  )}
                >
                  {tab.label}
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-[11px] font-extrabold tabular-nums',
                      active ? 'bg-white/20 text-cream-50' : 'bg-cream-200 text-cocoa-500',
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-[13px] font-bold text-cocoa-500">
            <span>{t('products.found', { count: filtered.length })}</span>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('');
                  setAvailability('all');
                }}
                className="font-bold text-tangerine-700 transition hover:text-tangerine-800"
              >
                {t('products.clearFilters')}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* ── Content ── */}
      {loading && products.length === 0 ? (
        <div className="space-y-3" aria-busy="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <Skeleton key={index} className="h-20 rounded-3xl" />
          ))}
        </div>
      ) : error && products.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          tone="berry"
          title={t('common.error')}
          body={t('admin.products.loadError')}
          action={
            <Button variant="outline" startIcon={<RefreshCw />} onClick={() => void handleRefresh()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={PackageOpen}
          tone="orange"
          title={t('admin.products.emptyTitle')}
          body={t('admin.products.emptyBody')}
          action={
            <Button startIcon={<Plus />} onClick={openCreate}>
              {t('admin.products.add')}
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Search}
          tone="cream"
          title={t('products.noResultsTitle')}
          body={t('admin.products.noResults')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch('');
                setCategoryFilter('');
                setAvailability('all');
              }}
            >
              {t('products.clearFilters')}
            </Button>
          }
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-4xl border border-cream-200 bg-white/85 shadow-soft lg:block">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-cream-200 bg-cream-100/70 text-[12px] font-extrabold uppercase tracking-wide text-cocoa-400">
                <tr>
                  <th className="px-5 py-3.5 text-start">{t('admin.products.colProduct')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.products.colCategory')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.products.colPrice')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.products.colStatus')}</th>
                  <th className="px-3 py-3.5 text-start">{t('admin.products.colPopularity')}</th>
                  <th className="px-5 py-3.5 text-end">{t('admin.products.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {filtered.map((product) => {
                  const name = localizedName(product, lang);
                  const description = localizedDescription(product, lang);
                  return (
                    <tr key={product.id} className="align-middle transition hover:bg-cream-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <ProductImage
                            src={product.image_url}
                            alt={name}
                            className="size-14 shrink-0 rounded-2xl object-cover"
                            iconClassName="size-6"
                          />
                          <div className="min-w-0 max-w-[280px]">
                            <p className="truncate font-extrabold text-cocoa-900">{name}</p>
                            {description ? (
                              <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-cocoa-500">{description}</p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <CategoryChip product={product} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 font-bold tabular-nums text-cocoa-700">
                        {product.price !== null ? formatPrice(product.price, product.currency, lang) : <span className="text-cocoa-300">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        {product.is_available ? (
                          <Badge tone="sage">{t('admin.products.available')}</Badge>
                        ) : (
                          <Badge tone="neutral">
                            <EyeOff aria-hidden />
                            {t('admin.products.unavailable')}
                          </Badge>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5">
                        <p className="font-extrabold tabular-nums text-cocoa-800">
                          {t('products.addedTimes', { count: product.add_count })}
                        </p>
                        <p className="mt-0.5 text-xs font-semibold text-cocoa-400">
                          {t('admin.dashboard.wishlistSaves', { count: product.wishlist_count })}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(product)}
                            aria-label={`${t('admin.products.edit')}: ${name}`}
                            title={t('admin.products.edit')}
                            className="grid size-9 place-items-center rounded-xl border border-cream-300 bg-white text-cocoa-600 transition hover:border-cocoa-200 hover:bg-cream-100 hover:text-cocoa-900"
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(product)}
                            aria-label={`${t('admin.products.delete')}: ${name}`}
                            title={t('admin.products.delete')}
                            className="grid size-9 place-items-center rounded-xl border border-berry-400/30 bg-white text-berry-600 transition hover:bg-berry-100"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / tablet cards */}
          <ul className="space-y-3 lg:hidden">
            {filtered.map((product) => {
              const name = localizedName(product, lang);
              const description = localizedDescription(product, lang);
              return (
                <li key={product.id} className="rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft">
                  <div className="flex items-start gap-3">
                    <ProductImage
                      src={product.image_url}
                      alt={name}
                      className="size-20 shrink-0 rounded-2xl object-cover"
                      iconClassName="size-7"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold leading-snug text-cocoa-900">{name}</p>
                      {description ? (
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-cocoa-500">{description}</p>
                      ) : null}
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {product.is_available ? (
                          <Badge tone="sage">{t('admin.products.available')}</Badge>
                        ) : (
                          <Badge tone="neutral">
                            <EyeOff aria-hidden />
                            {t('admin.products.unavailable')}
                          </Badge>
                        )}
                        <CategoryChip product={product} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-cream-200 pt-3">
                    <div className="text-[13px] font-bold text-cocoa-600">
                      {product.price !== null ? (
                        <span className="tabular-nums">{formatPrice(product.price, product.currency, lang)}</span>
                      ) : (
                        <span className="text-cocoa-400">—</span>
                      )}
                      <span className="mx-1.5 text-cocoa-300">·</span>
                      <span className="tabular-nums">
                        {t('products.addedTimes', { count: product.add_count })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="sm" startIcon={<Pencil />} onClick={() => openEdit(product)}>
                        {t('common.edit')}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        startIcon={<Trash2 />}
                        className="text-berry-600 hover:bg-berry-100 hover:text-berry-600"
                        onClick={() => setDeleting(product)}
                      >
                        {t('common.delete')}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <ProductFormModal
        open={formOpen}
        product={editing}
        onClose={() => setFormOpen(false)}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title={t('admin.products.deleteTitle', {
          name: deleting ? localizedName(deleting, lang) : '',
        })}
        body={t('admin.products.deleteBody')}
        confirmLabel={t('admin.products.deleteConfirm')}
        variant="danger"
        icon={Trash2}
      />
    </div>
  );
}
