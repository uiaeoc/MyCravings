import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { useCategories } from '@/contexts/CategoriesContext';
import { useToast } from '@/contexts/ToastContext';
import { getErrorMessage } from '@/lib/errors';
import { emitDataChanged } from '@/lib/events';
import { localizedName } from '@/lib/localize';
import { supabase } from '@/lib/supabase';
import type { Category } from '@/types/database';

/**
 * Safe category deletion: never deletes products. If products still use the
 * category, the admin picks a replacement category or leaves them uncategorized.
 */
export function CategoryDeleteModal({
  open,
  onClose,
  category,
  productCount,
  onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  category: Category | null;
  productCount: number;
  onDeleted: () => void | Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const { categories } = useCategories();
  const { toast } = useToast();

  const [reassignTo, setReassignTo] = useState('');
  const [deleting, setDeleting] = useState(false);

  const categoryId = category?.id ?? null;
  const others = categories.filter((item) => item.id !== categoryId);

  useEffect(() => {
    if (!open) return;
    setReassignTo('');
    setDeleting(false);
  }, [open, categoryId]);

  const name = category ? localizedName(category, i18n.language) : '';

  const handleDelete = async () => {
    if (!category || deleting) return;
    setDeleting(true);
    try {
      const { error } = await supabase.rpc('admin_delete_category', {
        p_category_id: category.id,
        p_reassign_to: productCount > 0 && reassignTo ? reassignTo : null,
      });
      if (error) {
        toast.error(getErrorMessage(error, t));
        return;
      }
      toast.success(t('admin.categories.deleted'));
      emitDataChanged('products');
      await onDeleted();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!deleting) onClose();
      }}
      title={t('admin.categories.deleteTitle', { name })}
      size="md"
      hideClose
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={deleting}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" loading={deleting} startIcon={<AlertTriangle />} onClick={() => void handleDelete()}>
            {t('admin.categories.deleteConfirm')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-berry-100 text-berry-600">
            <AlertTriangle className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 pt-0.5 text-[15px] leading-relaxed text-cocoa-600">
            {t('admin.categories.deleteBody', { count: productCount })}
          </div>
        </div>

        {productCount > 0 ? (
          <Select
            label={t('admin.categories.deleteReassignLabel')}
            value={reassignTo}
            disabled={deleting}
            onChange={(event) => setReassignTo(event.target.value)}
          >
            <option value="">{t('admin.categories.deleteUncategorize')}</option>
            {others.map((item) => (
              <option key={item.id} value={item.id}>
                {localizedName(item, i18n.language)}
              </option>
            ))}
          </Select>
        ) : null}

        <p className="flex items-start gap-2 rounded-2xl bg-sage-100/50 px-3.5 py-2.5 text-[13px] font-semibold leading-relaxed text-sage-700">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{t('admin.categories.deleteKeepNote')}</span>
        </p>
      </div>
    </Modal>
  );
}
