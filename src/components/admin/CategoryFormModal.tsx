import { AlertCircle, Check } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useCategories } from '@/contexts/CategoriesContext';
import { useToast } from '@/contexts/ToastContext';
import { CATEGORY_ICONS, categoryTint, resolveCategoryIcon } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { emitDataChanged } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { Category } from '@/types/database';

const CATEGORY_NAME_MAX = 40;
const ICON_NAMES = new Set(CATEGORY_ICONS.map((entry) => entry.name));

export function CategoryFormModal({
  open,
  onClose,
  category,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  category: Category | null;
  onSaved: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const { categories } = useCategories();
  const { toast } = useToast();
  const isEdit = Boolean(category);

  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [icon, setIcon] = useState<string>('Sparkles');
  const [errors, setErrors] = useState<{ nameEn?: string; nameAr?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const categoryId = category?.id ?? null;

  useEffect(() => {
    if (!open) return;
    setNameEn(category?.name_en ?? '');
    setNameAr(category?.name_ar ?? '');
    setIcon(category?.icon && ICON_NAMES.has(category.icon) ? category.icon : 'Sparkles');
    setErrors({});
    setFormError(null);
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, categoryId]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const cleanEn = nameEn.trim();
    const cleanAr = nameAr.trim();
    const nextErrors: typeof errors = {};
    if (!cleanEn) nextErrors.nameEn = t('validation.required');
    else if (cleanEn.length > CATEGORY_NAME_MAX) {
      nextErrors.nameEn = t('validation.nameTooLong', { max: CATEGORY_NAME_MAX });
    }
    if (!cleanAr) nextErrors.nameAr = t('validation.required');
    else if (cleanAr.length > CATEGORY_NAME_MAX) {
      nextErrors.nameAr = t('validation.nameTooLong', { max: CATEGORY_NAME_MAX });
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      if (category) {
        const { error } = await supabase
          .from('categories')
          .update({ name_en: cleanEn, name_ar: cleanAr, icon })
          .eq('id', category.id);
        if (error) {
          setFormError(getErrorMessage(error, t));
          return;
        }
        toast.success(t('admin.categories.toasts.updated'));
      } else {
        const nextOrder = categories.reduce((max, item) => Math.max(max, item.sort_order), -1) + 1;
        const { error } = await supabase.from('categories').insert({
          name_en: cleanEn,
          name_ar: cleanAr,
          icon,
          sort_order: nextOrder,
        });
        if (error) {
          setFormError(getErrorMessage(error, t));
          return;
        }
        toast.success(t('admin.categories.toasts.created'));
      }

      emitDataChanged('products');
      await onSaved();
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const PreviewIcon = resolveCategoryIcon(icon);
  const previewTint = categoryTint(icon);
  const previewName = nameEn.trim() || (nameAr.trim() ? nameAr.trim() : t('admin.categories.preview'));

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={isEdit ? t('admin.categories.editTitle') : t('admin.categories.addTitle')}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="category-form" loading={saving}>
            {saving
              ? t('admin.categories.saving')
              : isEdit
                ? t('admin.categories.save')
                : t('admin.categories.create')}
          </Button>
        </>
      }
    >
      <form id="category-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-berry-400/40 bg-berry-100/70 px-3.5 py-3 text-sm font-semibold leading-relaxed text-berry-600"
          >
            <AlertCircle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            <span>{formError}</span>
          </div>
        ) : null}

        {/* ── Preview ── */}
        <section>
          <p className="mb-2 text-sm font-bold text-cocoa-700">{t('admin.categories.preview')}</p>
          <div className="flex items-center gap-3.5 rounded-3xl border border-cream-200 bg-white/70 p-4">
            <span className={cn('grid size-14 shrink-0 place-items-center rounded-2xl', previewTint.bg, previewTint.text)}>
              <PreviewIcon className="size-7" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-cocoa-900" dir="auto">
                {previewName}
              </p>
              <p className="mt-0.5 text-xs font-bold text-cocoa-400">{t('admin.categories.currentIcon', { icon })}</p>
            </div>
          </div>
        </section>

        {/* ── Names ── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t('admin.categories.nameEn')}
            placeholder={t('admin.categories.nameEnPlaceholder')}
            value={nameEn}
            maxLength={CATEGORY_NAME_MAX}
            disabled={saving}
            onChange={(e) => {
              setNameEn(e.target.value);
              if (errors.nameEn) setErrors((prev) => ({ ...prev, nameEn: undefined }));
            }}
            error={errors.nameEn}
          />
          <Input
            label={t('admin.categories.nameAr')}
            placeholder={t('admin.categories.nameArPlaceholder')}
            dir="rtl"
            value={nameAr}
            maxLength={CATEGORY_NAME_MAX}
            disabled={saving}
            onChange={(e) => {
              setNameAr(e.target.value);
              if (errors.nameAr) setErrors((prev) => ({ ...prev, nameAr: undefined }));
            }}
            error={errors.nameAr}
          />
        </div>

        {/* ── Icon picker ── */}
        <fieldset>
          <legend className="mb-2 text-sm font-bold text-cocoa-700">{t('admin.categories.icon')}</legend>
          <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-10">
            {CATEGORY_ICONS.map((entry) => {
              const EntryIcon = entry.Icon;
              const selected = icon === entry.name;
              return (
                <button
                  key={entry.name}
                  type="button"
                  aria-label={entry.name}
                  aria-pressed={selected}
                  title={entry.name}
                  disabled={saving}
                  onClick={() => setIcon(entry.name)}
                  className={cn(
                    'relative grid aspect-square place-items-center rounded-2xl border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tangerine-500 disabled:cursor-not-allowed',
                    selected
                      ? 'border-tangerine-500 bg-tangerine-100 text-tangerine-800 shadow-soft'
                      : 'border-cream-200 bg-white/70 text-cocoa-500 hover:border-cream-300 hover:bg-cream-100 hover:text-cocoa-800',
                  )}
                >
                  <EntryIcon className="size-5" aria-hidden />
                  {selected ? (
                    <span className="absolute -end-1 -top-1 grid size-4 place-items-center rounded-full bg-tangerine-600 text-white shadow-soft">
                      <Check className="size-2.5" aria-hidden />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
