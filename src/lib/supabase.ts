import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database';

const url = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

/**
 * True only when a real Supabase URL + public anon/publishable key are present.
 * When false the app shows a setup screen instead of pretending to work.
 */
export const isSupabaseConfigured =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url) &&
  anonKey.length > 30 &&
  !anonKey.includes('YOUR-') &&
  !url.includes('YOUR-PROJECT-REF');

const FALLBACK_URL = 'https://placeholder.supabase.co';
const FALLBACK_KEY = 'placeholder-anon-key-placeholder-anon-key';

export const supabase: SupabaseClient<Database> = createClient<Database>(
  isSupabaseConfigured ? url.replace(/\/$/, '') : FALLBACK_URL,
  isSupabaseConfigured ? anonKey : FALLBACK_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce',
    },
  },
);

/** Public URL for a file stored in a public bucket. */
export function publicStorageUrl(bucket: 'avatars' | 'product-images', path: string): string {
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}
