import { supabase } from '@/lib/supabase';

/**
 * Extracts the object path from a public Supabase Storage URL.
 * Example: https://xxx.supabase.co/storage/v1/object/public/avatars/<uid>/<file>.jpg
 *          → <uid>/<file>.jpg
 */
export function storagePathFromPublicUrl(url: string | null | undefined, bucket: string): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const index = url.indexOf(marker);
  if (index === -1) return null;
  const raw = url.slice(index + marker.length).split('?')[0];
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Best-effort remove of a replaced file. Never throws and never blocks the UI. */
export async function removeStorageObject(
  bucket: 'avatars' | 'product-images',
  path: string | null | undefined,
): Promise<void> {
  if (!path) return;
  try {
    await supabase.storage.from(bucket).remove([path]);
  } catch {
    // Orphaned files are harmless — the storage policies still keep them scoped.
  }
}
