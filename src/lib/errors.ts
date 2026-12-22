import type { TFunction } from 'i18next';

/**
 * Error translation.
 * Database RPCs raise stable codes (e.g. "NOT_FRIENDS"), and PostgREST/Postgres
 * return standard codes (23505, 42501, ...). Both are mapped to translated text.
 */

interface ErrorLike {
  message?: string;
  code?: string;
  details?: string;
  hint?: string;
}

const RPC_CODE_RE = /^([A-Z][A-Z0-9_]{2,})/;

const PG_CODE_MAP: Record<string, string> = {
  '23505': 'UNIQUE_VIOLATION',
  '23503': 'FOREIGN_KEY',
  '23502': 'CHECK_VIOLATION',
  '23514': 'CHECK_VIOLATION',
  '42501': 'FORBIDDEN',
  '42P01': 'NOT_FOUND',
  PGRST116: 'NOT_FOUND',
  PGRST301: 'SESSION_EXPIRED',
  PGRST303: 'SESSION_EXPIRED',
};

function asErrorLike(error: unknown): ErrorLike {
  if (typeof error === 'string') return { message: error };
  if (typeof error === 'object' && error !== null) return error as ErrorLike;
  return {};
}

/** Returns the leading machine-readable code from an RPC error message, if any. */
export function getErrorCode(error: unknown): string | null {
  const message = asErrorLike(error).message ?? '';
  const match = message.trim().match(RPC_CODE_RE);
  return match ? match[1] : null;
}

export function isForeignKeyViolation(error: unknown): boolean {
  return asErrorLike(error).code === '23503';
}

export function isUniqueViolation(error: unknown): boolean {
  return asErrorLike(error).code === '23505';
}

export function getErrorMessage(error: unknown, t: TFunction): string {
  const err = asErrorLike(error);
  const code = typeof error === 'string' ? undefined : err.code;
  const message = err.message ?? '';
  const meta = `${err.details ?? ''} ${err.message ?? ''}`;

  if (code && PG_CODE_MAP[code]) {
    if (code === '23505') {
      if (/username/i.test(meta)) return t('errors.codes.USERNAME_TAKEN');
      return t('errors.codes.UNIQUE_VIOLATION');
    }
    return t(`errors.codes.${PG_CODE_MAP[code]}`);
  }

  const rpcCode = getErrorCode(message);
  if (rpcCode) {
    const translated = t(`errors.codes.${rpcCode}`, { defaultValue: '' });
    if (translated) return translated;
  }

  if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(message)) {
    return t('errors.network');
  }
  if (/invalid jwt|jwt expired|refresh token|session.*(missing|expired)/i.test(message)) {
    return t('errors.codes.SESSION_EXPIRED');
  }
  return t('errors.generic');
}
