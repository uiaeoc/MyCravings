import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertTriangle,
  FolderOpen,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CategoryDeleteModal } from '@/components/admin/CategoryDeleteModal';
import { CategoryFormModal } from '@/components/admin/CategoryFormModal';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import { useCategories } from '@/contexts/CategoriesContext';
import { useToast } from '@/contexts/ToastContext';
import { useProducts } from '@/hooks/useProducts';
import { categoryTint, resolveCategoryIcon } from '@/lib/constants';
import { emitDataChanged } from '@/lib/events';
import { localizedName } from '@/lib/localize';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { Category } from '@/types/database';

function SortableCategoryRow({
  category,
  index,
  productCount,
  disabled,
  onEdit,
  onDelete,
}: {
  category: Category;
  index: number;
  productCount: number;
  disabled: boolean;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
}) {
  const { t, i18n } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
    disabled,
  });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const lang = i18n.language;
  const primaryName = localizedName(category, lang);
  const secondaryName = i18n.language.startsWith('ar') ? category.name_en : category.name_ar;
  const tint = categoryTint(category.icon);
  const Icon = resolveCategoryIcon(category.icon);

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex items-center gap-2 rounded-3xl border bg-white/90 p-3 shadow-soft transition-colors sm:gap-3 sm:p-4',
        isDragging
          ? 'relative z-10 border-tangerine-300 shadow-lift'
          : 'border-cream-200 hover:border-cream-300',
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={t('admin.categories.dragHandle')}
        title={t('admin.categories.dragHandle')}
        disabled={disabled}
        className="grid size-10 shrink-0 touch-none place-items-center rounded-2xl text-cocoa-400 transition hover:bg-cream-100 hover:text-cocoa-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tangerine-500 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50 cursor-grab"
      >
        <GripVertical className="size-5" aria-hidden />
      </button>

      <span className="hidden size-7 shrink-0 place-items-center rounded-full bg-cream-100 text-xs font-extrabold tabular-nums text-cocoa-500 sm:grid">
        {index + 1}
      </span>

      <span className={cn('grid size-12 shrink-0 place-items-center rounded-2xl', tint.bg, tint.text)}>
        <Icon className="size-6" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-extrabold text-cocoa-900">{primaryName}</p>
        {secondaryName ? (
          <p className="truncate text-xs font-semibold text-cocoa-400" dir={i18n.language.startsWith('ar') ? 'ltr' : 'rtl'}>
            {secondaryName}
          </p>
        ) : null}
      </div>

      <Badge tone={productCount > 0 ? 'honey' : 'neutral'} className="hidden sm:inline-flex">
        {t('admin.categories.productCount', { count: productCount })}
      </Badge>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => onEdit(category)}
          disabled={disabled}
          aria-label={`${t('admin.categories.editTitle')}: ${primaryName}`}
          title={t('admin.categories.editTitle')}
          className="grid size-9 place-items-center rounded-xl border border-cream-300 bg-white text-cocoa-600 transition hover:border-cocoa-200 hover:bg-cream-100 hover:text-cocoa-900 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Pencil className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => onDelete(category)}
          disabled={disabled}
          aria-label={`${t('admin.categories.delete')}: ${primaryName}`}
          title={t('admin.categories.delete')}
          className="grid size-9 place-items-center rounded-xl border border-berry-400/30 bg-white text-berry-600 transition hover:bg-berry-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
    </li>
  );
}

export function AdminCategoriesPage() {
  const { t } = useTranslation();
  const { categories, loading, error, refresh } = useCategories();
  const { products, error: productsError, refresh: refreshProducts } = useProducts();
  const { toast } = useToast();

  const [ordered, setOrdered] = useState<Category[]>(categories);
  const [savingOrder, setSavingOrder] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  // Keep the local (drag-optimistic) order in sync with the server list.
  useEffect(() => {
    setOrdered(categories);
  }, [categories]);

  const productCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const product of products) {
      if (!product.category_id) continue;
      counts.set(product.category_id, (counts.get(product.category_id) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || savingOrder) return;
    const oldIndex = ordered.findIndex((item) => item.id === String(active.id));
    const newIndex = ordered.findIndex((item) => item.id === String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;

    const previous = ordered;
    const next = arrayMove(ordered, oldIndex, newIndex);
    setOrdered(next);
    setSavingOrder(true);

    void (async () => {
      try {
        const { error: reorderError } = await supabase.rpc('admin_reorder_categories', {
          p_category_ids: next.map((item) => item.id),
        });
        if (reorderError) {
          setOrdered(previous);
          toast.error(t('admin.categories.orderFailed'));
          return;
        }
        toast.success(t('admin.categories.orderSaved'));
        emitDataChanged('products');
        await refresh();
      } finally {
        setSavingOrder(false);
      }
    })();
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await Promise.all([refresh(), refreshProducts()]);
    } finally {
      setRefreshing(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    setFormOpen(true);
  };

  const loadFailed = (error || productsError) && categories.length === 0;
  const deletingCount = deleting ? (productCounts.get(deleting.id) ?? 0) : 0;

  return (
    <div>
      <PageHeader
        title={t('admin.categories.title')}
        subtitle={t('admin.categories.subtitle')}
        icon={FolderOpen}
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
              {t('admin.categories.add')}
            </Button>
          </>
        }
      />

      {loading && categories.length === 0 ? (
        <div className="space-y-3" aria-busy="true">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-[74px] rounded-3xl" />
          ))}
        </div>
      ) : loadFailed ? (
        <EmptyState
          icon={AlertTriangle}
          tone="berry"
          title={t('common.error')}
          body={t('admin.categories.loadError')}
          action={
            <Button variant="outline" startIcon={<RefreshCw />} onClick={() => void handleRefresh()}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : ordered.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          tone="orange"
          title={t('admin.categories.emptyTitle')}
          body={t('admin.categories.emptyBody')}
          action={
            <Button startIcon={<Plus />} onClick={openCreate}>
              {t('admin.categories.add')}
            </Button>
          }
        />
      ) : (
        <section className="rounded-4xl border border-cream-200 bg-white/70 p-3 shadow-soft sm:p-5">
          <div className="mb-3 flex min-h-6 items-center justify-between gap-2 px-1">
            <p className="text-[13px] font-bold text-cocoa-500">
              {t('admin.categories.count', { count: ordered.length })}
            </p>
            {savingOrder ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-tangerine-700" role="status">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                {t('common.saving')}
              </span>
            ) : null}
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={ordered.map((item) => item.id)} strategy={verticalListSortingStrategy}>
              <ul className="space-y-2.5">
                {ordered.map((category, index) => (
                  <SortableCategoryRow
                    key={category.id}
                    category={category}
                    index={index}
                    productCount={productCounts.get(category.id) ?? 0}
                    disabled={savingOrder}
                    onEdit={openEdit}
                    onDelete={setDeleting}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </section>
      )}

      <CategoryFormModal
        open={formOpen}
        category={editing}
        onClose={() => setFormOpen(false)}
        onSaved={refresh}
      />

      <CategoryDeleteModal
        open={deleting !== null}
        category={deleting}
        productCount={deletingCount}
        onClose={() => setDeleting(null)}
        onDeleted={async () => {
          await Promise.all([refresh(), refreshProducts()]);
        }}
      />
    </div>
  );
}
