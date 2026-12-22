import { isArabic } from '@/lib/utils';

type BilingualName = { name_en: string; name_ar: string };
type BilingualDescription = { description_en: string; description_ar: string };

/** Arabic name when available; falls back to English. */
export function localizedName(item: BilingualName, lang: string): string {
  if (isArabic(lang)) return item.name_ar?.trim() || item.name_en;
  return item.name_en;
}

export function localizedDescription(item: BilingualDescription, lang: string): string {
  if (isArabic(lang)) return item.description_ar?.trim() || item.description_en;
  return item.description_en;
}

export function hasArabicName(item: BilingualName): boolean {
  return Boolean(item.name_ar?.trim());
}
