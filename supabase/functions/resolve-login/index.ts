// ════════════════════════════════════════════════════════════════════
// My Cravings — `resolve-login` Edge Function
//
// Supabase's password sign-in only understands email addresses. So that
// people can sign in with their username, the app calls this function with
// { identifier: "<username>" } and receives { email: "<email>" }, which it
// then uses with supabase.auth.signInWithPassword (the password is only
// ever sent to Supabase Auth, never to this function).
//
// Security notes:
//   • Deploy with JWT verification OFF (callers are not signed in yet):
//       supabase functions deploy resolve-login --no-verify-jwt
//   • The service-role key stays in the function's environment.
//   • Only usernames matching the public username format are accepted.
//   • Disabled accounts answer exactly like unknown usernames.
//   • The response only contains the email (never ids, roles or profile data).
//   • Set APP_ORIGINS (comma-separated, e.g. "https://my-cravings.pages.dev")
//     to restrict which origins may call the function from a browser.
// ════════════════════════════════════════════════════════════════════

import { createClient } from 'npm:@supabase/supabase-js@2';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;

function corsHeaders(req: Request): Record<string, string> {
  const allowed = (Deno.env.get('APP_ORIGINS') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const origin = req.headers.get('origin') ?? '';

  let allowOrigin = '*';
  if (allowed.length > 0) {
    allowOrigin = allowed.includes(origin) ? origin : allowed[0];
  }

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function json(req: Request, body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

/** Escapes LIKE wildcards so `_` in usernames matches literally. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return json(req, { error: 'METHOD_NOT_ALLOWED' }, 405);
  }

  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return json(req, { error: 'INVALID_IDENTIFIER' }, 400);
  }

  const raw =
    payload && typeof payload === 'object' && typeof (payload as { identifier?: unknown }).identifier === 'string'
      ? (payload as { identifier: string }).identifier
      : '';
  const identifier = raw.trim().toLowerCase();

  if (!USERNAME_RE.test(identifier)) {
    return json(req, { error: 'INVALID_IDENTIFIER' }, 400);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return json(req, { error: 'SERVER_CONFIG' }, 500);
  }

  try {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('id, is_disabled')
      .ilike('username', escapeLike(identifier))
      .limit(1)
      .maybeSingle();

    if (profileError) {
      console.error('resolve-login: profile lookup failed', profileError.message);
      return json(req, { error: 'LOOKUP_FAILED' }, 500);
    }

    // Unknown and disabled accounts get the exact same answer.
    if (!profile || profile.is_disabled) {
      return json(req, { error: 'NOT_FOUND' }, 404);
    }

    const { data: userData, error: userError } = await admin.auth.admin.getUserById(profile.id);
    if (userError || !userData.user?.email) {
      return json(req, { error: 'NOT_FOUND' }, 404);
    }

    return json(req, { email: userData.user.email });
  } catch (error) {
    console.error('resolve-login: unexpected error', error);
    // Never leak internals — the client maps anything unknown to a generic message.
    return json(req, { error: 'SERVER_ERROR' }, 500);
  }
});
