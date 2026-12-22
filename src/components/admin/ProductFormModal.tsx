import { AlertCircle, EyeOff, ImagePlus, Sparkles } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { ProductImage } from '@/components/products/ProductImage';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Toggle } from '@/components/ui/Toggle';
import { useAuth } from '@/contexts/AuthContext';
import { useCategories } from '@/contexts/CategoriesContext';
import { useToast } from '@/contexts/ToastContext';
import { CURRENCIES, LIMITS } from '@/lib/constants';
import { getErrorMessage } from '@/lib/errors';
import { emitDataChanged } from '@/lib/events';
import { localizedName } from '@/lib/localize';
import { publicStorageUrl, supabase } from '@/lib/supabase';
import { removeStorageObject, storagePathFromPublicUrl } from '@/lib/storage';
import {
  PRODUCT_IMAGE_MAX_MB,
  cn,
  imageExtension,
  validateImageFile,
} from '@/lib/utils';
import type { Product } from '@/types/database';

type FieldErrors = {
  nameEn?: string;
  nameAr?: string;
  descEn?: string;
  descAr?: string;
  price?: string;
  image?: string;
};

/** Converts Arabic-Indic / Persian digits to ASCII so a price typed in Arabic still parses. */
function normalizeDigits(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, '.');
}

function parsePrice(raw: string): number | null | 'invalid' {
  const cleaned = normalizeDigits(raw).trim();
  if (!cleaned) return null;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(cleaned)) return 'invalid';
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0 || value > 99999999.99) return 'invalid';
  return Math.round(value * 100) / 100;
}

export function ProductFormModal({
  open,
  onClose,
  product,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** `null` → create a new product; a row → edit it. */
  product: Product | null;
  onSaved: () => void | Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { categories } = useCategories();
  const { toast } = useToast();
  const lang = i18n.language;
  const isEdit = Boolean(product);

  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [descEn, setDescEn] = useState('');
  const [descAr, setDescAr] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [available, setAvailable] = useState(true);

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const productId = product?.id ?? null;

  // Reset the form each time the modal opens or the edited product changes.
  useEffect(() => {
    if (!open) return;
    setNameEn(product?.name_en ?? '');
    setNameAr(product?.name_ar ?? '');
    setDescEn(product?.description_en ?? '');
    setDescAr(product?.description_ar ?? '');
    setCategoryId(product?.category_id ?? '');
    setPrice(product?.price !== null && product?.price !== undefined ? String(product.price) : '');
    setCurrency(product?.currency ?? 'USD');
    setAvailable(product?.is_available ?? true);
    setImageFile(null);
    setImagePreview(null);
    setErrors({});
    setFormError(null);
    setSaving(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, productId]);

  // Release object URLs used for the local preview.
  useEffect(() => {
    return () => {
      if (imagePreview) URL.revokeObjectURL(imagePreview);
    };
  }, [imagePreview]);

  const handlePickImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    const validation = validateImageFile(file, PRODUCT_IMAGE_MAX_MB);
    if (validation === 'type') {
      setErrors((prev) => ({ ...prev, image: t('validation.imageWrongType') }));
      return;
    }
    if (validation === 'size') {
      setErrors((prev) => ({ ...prev, image: t('validation.imageTooLarge', { max: PRODUCT_IMAGE_MAX_MB }) }));
      return;
    }
    setErrors((prev) => ({ ...prev, image: undefined }));
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);

    const cleanNameEn = nameEn.trim();
    const cleanNameAr = nameAr.trim();
    const cleanDescEn = descEn.trim();
    const cleanDescAr = descAr.trim();
    const parsedPrice = parsePrice(price);
    const hasImage = Boolean(imageFile || product?.image_url);

    const nextErrors: FieldErrors = {};
    if (!cleanNameEn) nextErrors.nameEn = t('validation.required');
    else if (cleanNameEn.length > LIMITS.PRODUCT_NAME_MAX) {
      nextErrors.nameEn = t('validation.nameTooLong', { max: LIMITS.PRODUCT_NAME_MAX });
    }
    if (cleanNameAr.length > LIMITS.PRODUCT_NAME_MAX) {
      nextErrors.nameAr = t('validation.nameTooLong', { max: LIMITS.PRODUCT_NAME_MAX });
    }
    if (cleanDescEn.length > LIMITS.PRODUCT_DESC_MAX) {
      nextErrors.descEn = t('validation.nameTooLong', { max: LIMITS.PRODUCT_DESC_MAX });
    }
    if (cleanDescAr.length > LIMITS.PRODUCT_DESC_MAX) {
      nextErrors.descAr = t('validation.nameTooLong', { max: LIMITS.PRODUCT_DESC_MAX });
    }
    if (parsedPrice === 'invalid') nextErrors.price = t('validation.priceInvalid');
    if (!hasImage) nextErrors.image = t('validation.imageRequired');

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || parsedPrice === 'invalid' || !hasImage) return;

    setSaving(true);
    let uploadedPath: string | null = null;
    try {
      let nextImageUrl = product?.image_url ?? '';
      if (imageFile) {
        const path = `${crypto.randomUUID()}.${imageExtension(imageFile)}`;
        const { error: uploadError } = await supabase.storage.from('product-images').upload(path, imageFile, {
          cacheControl: '3600',
          upsert: false,
          contentType: imageFile.type,
        });
        if (uploadError) {
          setFormError(t('admin.products.form.imageUploadFailed'));
          return;
        }
        uploadedPath = path;
        nextImageUrl = publicStorageUrl('product-images', path);
      }

      const payload = {
        name_en: cleanNameEn,
        name_ar: cleanNameAr,
        description_en: cleanDescEn,
        description_ar: cleanDescAr,
        price: parsedPrice,
        currency,
        category_id: categoryId || null,
        image_url: nextImageUrl,
        is_available: available,
      };

      if (product) {
        const { error: updateError } = await supabase
          .from('products')
          .update(payload)
          .eq('id', product.id);
        if (updateError) {
          if (uploadedPath) void removeStorageObject('product-images', uploadedPath);
          setFormError(getErrorMessage(updateError, t));
          return;
        }
        // Best-effort cleanup of the image we just replaced.
        if (uploadedPath && product.image_url) {
          const oldPath = storagePathFromPublicUrl(product.image_url, 'product-images');
          if (oldPath && oldPath !== uploadedPath) void removeStorageObject('product-images', oldPath);
        }
        toast.success(t('admin.products.toasts.updated'));
      } else {
        const { error: insertError } = await supabase.from('products').insert({
          ...payload,
          created_by: user?.id ?? null,
        });
        if (insertError) {
          if (uploadedPath) void removeStorageObject('product-images', uploadedPath);
          setFormError(getErrorMessage(insertError, t));
          return;
        }
        toast.success(t('admin.products.toasts.created'));
      }

      emitDataChanged('products');
      await onSaved();
      onClose();
    } catch (err) {
      if (uploadedPath) void removeStorageObject('product-images', uploadedPath);
      setFormError(getErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const previewSrc = imagePreview ?? (product?.image_url || null);
  const previewName = nameEn.trim() || (product ? localizedName(product, lang) : t('admin.products.form.imagePreviewAlt'));

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={isEdit ? t('admin.products.editTitle') : t('admin.products.addTitle')}
      size="xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form="product-form" loading={saving}>
            {saving
              ? isEdit
                ? t('admin.products.form.saving')
                : t('admin.products.form.creating')
              : isEdit
                ? t('admin.products.form.save')
                : t('admin.products.form.create')}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-berry-400/40 bg-berry-100/70 px-3.5 py-3 text-sm font-semibold leading-relaxed text-berry-600"
          >
            <AlertCircle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            <span>{formError}</span>
          </div>
        ) : null}

        {/* ── Photo ── */}
        <section>
          <p className="mb-2 text-sm font-bold text-cocoa-700">{t('admin.products.form.image')}</p>
          <div className="flex flex-col gap-4 rounded-3xl border border-cream-200 bg-white/70 p-4 sm:flex-row sm:items-center">
            <ProductImage
              key={previewSrc ?? 'no-image'}
              src={previewSrc}
              alt={previewName}
              className="aspect-[4/3] w-full shrink-0 rounded-2xl object-cover shadow-soft sm:w-44"
              iconClassName="size-8"
            />
            <div className="min-w-0 flex-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={handlePickImage}
                disabled={saving}
                aria-label={t('admin.products.form.image')}
              />
              <Button
                variant="outline"
                size="sm"
                startIcon={<ImagePlus />}
                disabled={saving}
                onClick={() => fileInputRef.current?.click()}
              >
                {previewSrc ? t('admin.products.form.imageChange') : t('admin.products.form.imageUpload')}
              </Button>
              <p className="mt-2 text-[13px] leading-relaxed text-cocoa-500">{t('admin.products.form.imageHint')}</p>
              {errors.image ? (
                <p className="mt-1.5 text-[13px] font-semibold text-berry-600" role="alert">
                  {errors.image}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* ── Names ── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label={t('admin.products.form.nameEn')}
            placeholder={t('admin.products.form.nameEnPlaceholder')}
            value={nameEn}
            maxLength={LIMITS.PRODUCT_NAME_MAX}
            disabled={saving}
            onChange={(e) => {
              setNameEn(e.target.value);
              if (errors.nameEn) setErrors((prev) => ({ ...prev, nameEn: undefined }));
            }}
            error={errors.nameEn}
            labelExtra={
              <span className="font-bold tabular-nums text-cocoa-400">
                {t('profile.bioCounter', { count: nameEn.trim().length, max: LIMITS.PRODUCT_NAME_MAX })}
              </span>
            }
          />
          <Input
            label={t('admin.products.form.nameAr')}
            placeholder={t('admin.products.form.nameArPlaceholder')}
            dir="rtl"
            value={nameAr}
            maxLength={LIMITS.PRODUCT_NAME_MAX}
            disabled={saving}
            onChange={(e) => {
              setNameAr(e.target.value);
              if (errors.nameAr) setErrors((prev) => ({ ...prev, nameAr: undefined }));
            }}
            error={errors.nameAr}
            hint={t('admin.products.form.nameArHint')}
          />
        </div>

        {/* ── Descriptions ── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Textarea
            label={t('admin.products.form.descEn')}
            placeholder={t('admin.products.form.descEnPlaceholder')}
            rows={3}
            value={descEn}
            maxLength={LIMITS.PRODUCT_DESC_MAX}
            disabled={saving}
            onChange={(e) => {
              setDescEn(e.target.value);
              if (errors.descEn) setErrors((prev) => ({ ...prev, descEn: undefined }));
            }}
            error={errors.descEn}
            labelExtra={
              <span className="font-bold tabular-nums text-cocoa-400">
                {t('profile.bioCounter', { count: descEn.trim().length, max: LIMITS.PRODUCT_DESC_MAX })}
              </span>
            }
          />
          <Textarea
            label={t('admin.products.form.descAr')}
            placeholder={t('admin.products.form.descArPlaceholder')}
            rows={3}
            dir="rtl"
            value={descAr}
            maxLength={LIMITS.PRODUCT_DESC_MAX}
            disabled={saving}
            onChange={(e) => {
              setDescAr(e.target.value);
              if (errors.descAr) setErrors((prev) => ({ ...prev, descAr: undefined }));
            }}
            error={errors.descAr}
            hint={t('admin.products.form.descArHint')}
          />
        </div>

        {/* ── Category / price / currency ── */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            label={t('admin.products.form.category')}
            value={categoryId}
            disabled={saving}
            onChange={(e) => setCategoryId(e.target.value)}
            containerClassName="sm:col-span-2"
          >
            <option value="">{t('admin.products.form.noCategory')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {localizedName(category, lang)}
              </option>
            ))}
          </Select>

          <Input
            label={t('admin.products.form.price')}
            placeholder={t('admin.products.form.pricePlaceholder')}
            inputMode="decimal"
            dir="ltr"
            value={price}
            disabled={saving}
            onChange={(e) => {
              setPrice(e.target.value);
              if (errors.price) setErrors((prev) => ({ ...prev, price: undefined }));
            }}
            error={errors.price}
          />

          <Select
            label={t('admin.products.form.currency')}
            value={currency}
            disabled={saving}
            onChange={(e) => setCurrency(e.target.value)}
          >
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
          <p className="text-[13px] leading-relaxed text-cocoa-500 sm:col-span-2 lg:col-span-4">
            {t('admin.products.form.priceHint')}
          </p>
        </div>

        {/* ── Availability ── */}
        <div
          className={cn(
            'rounded-3xl border p-4 transition',
            available ? 'border-sage-400/40 bg-sage-100/40' : 'border-cream-300 bg-cream-100/60',
          )}
        >
          <Toggle
            id="product-available"
            checked={available}
            onChange={setAvailable}
            disabled={saving}
            label={t('admin.products.form.available')}
            description={t('admin.products.form.availableHint')}
          />
          {available ? (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-sage-700">
              <Sparkles className="size-3.5" aria-hidden />
              {t('admin.products.available')}
            </p>
          ) : (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-cocoa-500">
              <EyeOff className="size-3.5" aria-hidden />
              {t('admin.products.unavailable')}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}
