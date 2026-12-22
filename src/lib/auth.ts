import type { TFunction } from 'i18next';
import { supabase } from '@/lib/supabase';
import { USERNAME_PATTERN } from '@/lib/constants';

export type AuthFlowErrorCode =
  | 'IDENTIFIER_NOT_FOUND'
  | 'USERNAME_LOGIN_UNAVAILABLE'
  | 'INVALID_IDENTIFIER';

export class AuthFlowError extends Error {
  code: AuthFlowErrorCode;

  constructor(code: AuthFlowErrorCode) {
    super(code);
    this.name = 'AuthFlowError';
    this.code = code;
  }
}

/**
 * Sign in with email + password, or with username + password.
 *
 * Supabase's password grant only understands email addresses. For usernames we
 * call the `resolve-login` Edge Function, which resolves username → email on
 * the server using the service-role key (never exposed to the browser).
 */
export async function signInWithIdentifier(identifier: string, password: string): Promise<void> {
  const trimmed = identifier.trim();
  let email = trimmed;

  if (!trimmed.includes('@')) {
    if (!USERNAME_PATTERN.test(trimmed)) throw new AuthFlowError('INVALID_IDENTIFIER');

    let data: { email?: string } | null = null;
    let fnError: unknown = null;
    try {
      const res = await supabase.functions.invoke<{ email?: string; error?: string }>('resolve-login', {
        body: { identifier: trimmed },
      });
      data = res.data;
      fnError = res.error;
    } catch (err) {
      fnError = err;
    }

    if (fnError || !data?.email) {
      const context = (fnError as { context?: Response } | null)?.context;
      if (context && typeof context.json === 'function') {
        try {
          const body = (await context.clone().json()) as { error?: string };
          if (body?.error === 'NOT_FOUND') throw new AuthFlowError('IDENTIFIER_NOT_FOUND');
        } catch (inner) {
          if (inner instanceof AuthFlowError) throw inner;
        }
      }
      if (context?.status === 400) throw new AuthFlowError('INVALID_IDENTIFIER');
      throw new AuthFlowError('USERNAME_LOGIN_UNAVAILABLE');
    }
    email = data.email;
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

/** Maps Supabase Auth / flow errors to translated, human-friendly messages. */
export function mapAuthError(error: unknown, t: TFunction): string {
  if (error instanceof AuthFlowError) return t(`auth.errors.${error.code}`);

  const err = (typeof error === 'object' && error !== null ? error : {}) as {
    code?: string;
    message?: string;
  };
  const code = (err.code ?? '').toLowerCase();
  const msg = (err.message ?? '').toLowerCase();

  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return t('auth.errors.invalidCredentials');
  }
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return t('auth.errors.emailNotConfirmed');
  }
  if (code === 'user_already_exists' || code === 'email_exists' || msg.includes('already registered')) {
    return t('auth.errors.emailInUse');
  }
  if (code === 'weak_password' || msg.includes('password should be at least')) {
    return t('auth.errors.weakPassword');
  }
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    msg.includes('rate limit') ||
    msg.includes('security purposes')
  ) {
    return t('auth.errors.rateLimited');
  }
  if (
    code === 'email_address_invalid' ||
    code === 'validation_failed' ||
    msg.includes('invalid format') ||
    msg.includes('unable to validate email')
  ) {
    return t('auth.errors.invalidEmail');
  }
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider')) {
    return t('auth.errors.oauthNotEnabled');
  }
  if (msg.includes('username_taken') || msg.includes('database error saving new user')) {
    return t('auth.errors.usernameTaken');
  }
  if (msg.includes('failed to fetch') || msg.includes('networkerror')) {
    return t('auth.errors.network');
  }
  return t('auth.errors.generic');
}
