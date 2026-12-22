import type { TFunction } from 'i18next';
import type { ActivityLog, AdminActionType, AppNotification, Json } from '@/types/database';
import { isArabic } from '@/lib/utils';

export type JsonRecord = Record<string, unknown>;

export function asRecord(value: Json | undefined | null): JsonRecord {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as JsonRecord;
  return {};
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function actorHandle(value: unknown, t: TFunction): string {
  const name = str(value);
  return name ? `@${name}` : t('notifications.someone');
}

// ── Notifications ─────────────────────────────────────────────────────
export interface NotificationView {
  text: string;
  /** Extra line, currently used for the admin-written warning message. */
  detail: string | null;
  /** Where clicking the notification should take the user. */
  link: string | null;
  actorUsername: string | null;
  requestId: string | null;
  cartId: string | null;
}

export function describeNotification(n: AppNotification, t: TFunction, lang: string): NotificationView {
  const d = asRecord(n.data);
  const actor = actorHandle(d.actor_username, t);
  const actorUsername = str(d.actor_username);
  const requestId = str(d.request_id);
  const cartId = str(d.cart_id);
  const empty = { detail: null, link: null, actorUsername, requestId, cartId } as const;

  switch (n.type) {
    case 'friend_request':
      return { ...empty, text: t('notifications.types.friend_request', { actor }), link: '/friends?tab=requests' };
    case 'friend_accepted':
      return { ...empty, text: t('notifications.types.friend_accepted', { actor }), link: '/friends' };
    case 'cart_received':
      return { ...empty, text: t('notifications.types.cart_received', { actor }), link: '/carts/received' };
    case 'cart_accepted':
      return { ...empty, text: t('notifications.types.cart_accepted', { actor }), link: '/carts/sent' };
    case 'cart_declined':
      return { ...empty, text: t('notifications.types.cart_declined', { actor }), link: '/carts/sent' };
    case 'cart_completed':
      return { ...empty, text: t('notifications.types.cart_completed', { actor }), link: '/carts/sent' };
    case 'warning': {
      const localized = isArabic(lang) ? d.message_ar || d.message_en : d.message_en || d.message_ar;
      return { ...empty, text: t('notifications.types.warning'), detail: str(localized), link: '/activity' };
    }
    case 'account_status': {
      let text: string;
      if (d.is_disabled === true) text = t('notifications.types.account_disabled');
      else if (d.is_restricted === true) text = t('notifications.types.account_restricted');
      else text = t('notifications.types.account_active');
      return { ...empty, text, link: '/activity' };
    }
    default:
      return { ...empty, text: t('notifications.types.unknown'), link: '/activity' };
  }
}

// ── Activity timeline ─────────────────────────────────────────────────
export function describeActivity(log: ActivityLog, currentUserId: string | null, t: TFunction): string {
  const d = asRecord(log.data);
  const actor = str(d.actor_username) ? `@${d.actor_username}` : t('notifications.someone');
  const target = str(d.target_username) ? `@${d.target_username}` : t('notifications.someone');

  switch (log.type) {
    case 'friend_request_sent':
      return t('logs.friend_request_sent', { target_username: target });
    case 'friend_request_received':
      return t('logs.friend_request_received', { actor_username: actor });
    case 'friend_request_accepted':
      return t('logs.friend_request_accepted', { actor_username: actor });
    case 'friend_accepted':
      return t('logs.friend_accepted', { actor_username: actor });
    case 'friend_request_declined':
      return t('logs.friend_request_declined', { actor_username: actor });
    case 'friend_request_cancelled':
      return t('logs.friend_request_cancelled', { target_username: target });
    case 'cart_sent':
      return t('logs.cart_sent', { target_username: target });
    case 'cart_received':
      return t('logs.cart_received', { actor_username: actor });
    case 'cart_accepted':
      return t('logs.cart_accepted', { actor_username: actor });
    case 'cart_declined':
      return t('logs.cart_declined', { actor_username: actor });
    case 'cart_responded_accepted':
      return t('logs.cart_responded_accepted', { target_username: target });
    case 'cart_responded_declined':
      return t('logs.cart_responded_declined', { target_username: target });
    case 'cart_completed':
      return log.actor_id && log.actor_id === currentUserId
        ? t('logs.cart_completed_self')
        : t('logs.cart_completed_other', { actor_username: actor });
    default:
      return t('logs.unknown');
  }
}

/** Where a timeline row should link to, based on the cart's/request's context. */
export function activityLink(log: ActivityLog): string | null {
  const d = asRecord(log.data);
  switch (log.type) {
    case 'cart_sent':
    case 'cart_accepted':
    case 'cart_declined':
      return '/carts/sent';
    case 'cart_received':
    case 'cart_responded_accepted':
    case 'cart_responded_declined':
      return '/carts/received';
    case 'cart_completed':
      return d.role === 'sender' ? '/carts/sent' : '/carts/received';
    case 'friend_request_sent':
    case 'friend_request_received':
    case 'friend_request_accepted':
    case 'friend_accepted':
    case 'friend_request_declined':
    case 'friend_request_cancelled':
      return '/friends';
    default:
      return null;
  }
}

// ── Admin action log ──────────────────────────────────────────────────
export function describeAdminAction(
  action: AdminActionType | string,
  details: Json | undefined | null,
  t: TFunction,
): string {
  const d = asRecord(details);
  const name = str(d.name) ?? '—';
  const username = str(d.username) ?? '—';

  switch (action) {
    case 'product_created':
    case 'product_updated':
    case 'product_deleted':
    case 'category_created':
    case 'category_updated':
    case 'category_deleted':
      return t(`admin.actions.${action}`, { name });
    case 'categories_reordered':
      return t('admin.actions.categories_reordered');
    case 'user_status_updated':
      if (d.is_disabled === true) return t('admin.actions.user_status_disabled', { username });
      if (d.is_restricted === true) return t('admin.actions.user_status_restricted', { username });
      return t('admin.actions.user_status_active', { username });
    case 'warning_sent':
      return t('admin.actions.warning_sent', { username });
    case 'user_deleted':
      return t('admin.actions.user_deleted', { username });
    default:
      return t('admin.actions.unknown');
  }
}
