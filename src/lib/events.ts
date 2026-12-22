/**
 * Tiny app-wide event bus used to keep pages in sync after a mutation that
 * happened somewhere else (for example accepting a friend request from a toast).
 */
export type DataScope =
  | 'friends'
  | 'carts'
  | 'wishlist'
  | 'products'
  | 'profile'
  | 'activity'
  | 'notifications';

export const DATA_CHANGED_EVENT = 'mc:data-changed';

export function emitDataChanged(...scopes: DataScope[]): void {
  window.dispatchEvent(new CustomEvent<{ scopes: DataScope[] }>(DATA_CHANGED_EVENT, { detail: { scopes } }));
}
