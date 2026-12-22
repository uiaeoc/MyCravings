import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function isArabic(lang: string): boolean {
  return lang.startsWith('ar');
}

/** BCP-47 locale used for dates and numbers. */
export function intlLocale(lang: string): string {
  // Arabic month/weekday names, with Latin digits (what most users in the region read daily).
  return isArabic(lang) ? 'ar-u-nu-latn' : 'en-US';
}

/** "2 hours ago" / "قبل ساعتين" using Intl.RelativeTimeFormat. */
export function timeAgo(iso: string, lang: string): string {
  const date = new Date(iso);
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(lang), { numeric: 'auto' });

  if (abs < 45) return rtf.format(diffSeconds, 'second');
  if (abs < 3600) return rtf.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diffSeconds / 3600), 'hour');
  if (abs < 604800) return rtf.format(Math.round(diffSeconds / 86400), 'day');
  if (abs < 2629800) return rtf.format(Math.round(diffSeconds / 604800), 'week');
  if (abs < 31557600) return rtf.format(Math.round(diffSeconds / 2629800), 'month');
  return rtf.format(Math.round(diffSeconds / 31557600), 'year');
}

export function formatDate(iso: string, lang: string, withTime = false): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(intlLocale(lang), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  }).format(date);
}

export function formatShortDay(isoDay: string, lang: string): string {
  // isoDay looks like "2026-12-22"; parse as local date to avoid timezone shifting.
  const [y, m, d] = isoDay.split('-').map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  return new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'short' }).format(date);
}

export function formatPrice(price: number, currency: string, lang: string): string {
  try {
    return new Intl.NumberFormat(intlLocale(lang), {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
      minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    }).format(price);
  } catch {
    return `${price.toFixed(2)} ${currency}`;
  }
}

/** First character used in avatar fallbacks. */
export function avatarLetter(name: string): string {
  return (name.trim()[0] ?? '?').toUpperCase();
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const AVATAR_MAX_MB = 2;
export const PRODUCT_IMAGE_MAX_MB = 5;

export type ImageValidationError = 'type' | 'size';

/** Client-side guard; the bucket's own limits & MIME allow-list enforce this server-side too. */
export function validateImageFile(file: File, maxMb: number): ImageValidationError | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return 'type';
  if (file.size > maxMb * 1024 * 1024) return 'size';
  return null;
}

export function imageExtension(file: File): string {
  switch (file.type) {
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return 'jpg';
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Strips characters that could break PostgREST `.or()` filters or act as unexpected wildcards. */
export function sanitizeSearchTerm(input: string): string {
  return input.replace(/[,()%_\\"]/g, ' ').replace(/\s+/g, ' ').trim();
}
