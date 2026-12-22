/**
 * Base URL used for every auth redirect (OAuth, email confirmation, password reset).
 *
 * It follows the address the app is open on, so:
 * - local development → http://localhost:5173 (or the port Vite picked)
 * - Vercel production → the deployed site URL
 * - Vercel preview → that preview URL
 *
 * Supabase only accepts redirect URLs listed in Authentication → URL Configuration.
 * If the current origin is not listed, Supabase falls back to its Site URL.
 */
export function appOrigin(): string {
  const { origin } = window.location;
  if (origin && origin !== 'null') return origin;
  return 'http://localhost:5173';
}

/** Absolute URL inside the app, for example appUrl('/reset-password'). */
export function appUrl(path = '/'): string {
  const base = appOrigin().replace(/\/+$/, '');
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${base}${clean}`;
}
