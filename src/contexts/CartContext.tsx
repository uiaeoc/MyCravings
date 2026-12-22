import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { LIMITS } from '@/lib/constants';
import { localizedName } from '@/lib/localize';
import { clampNumber } from '@/lib/utils';
import type { Product } from '@/types/database';

export interface CartLine {
  productId: string;
  qty: number;
}

interface CartContextValue {
  lines: CartLine[];
  /** Total units across all lines (used for the cart badge). */
  count: number;
  isOpen: boolean;
  qtyOf: (productId: string) => number;
  /** Adds one unit and shows a confirmation toast. */
  add: (product: Product) => void;
  setQty: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  removeMany: (productIds: string[]) => void;
  clear: () => void;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_PREFIX = 'mc_cart_v1:';

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

function readStoredLines(userId: string): CartLine[] {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const merged = new Map<string, number>();
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const { productId, qty } = entry as { productId?: unknown; qty?: unknown };
      if (typeof productId !== 'string' || typeof qty !== 'number' || !Number.isFinite(qty)) continue;
      const clean = clampNumber(Math.trunc(qty), 1, LIMITS.CART_MAX_QTY);
      merged.set(productId, clampNumber((merged.get(productId) ?? 0) + clean, 1, LIMITS.CART_MAX_QTY));
    }
    return Array.from(merged, ([productId, qty]) => ({ productId, qty }));
  } catch {
    return [];
  }
}

function writeStoredLines(userId: string | null, lines: CartLine[]): void {
  if (!userId) return;
  try {
    if (lines.length === 0) window.localStorage.removeItem(storageKey(userId));
    else window.localStorage.setItem(storageKey(userId), JSON.stringify(lines));
  } catch {
    // Storage may be full or blocked — the cart still works for this session.
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, profile } = useAuth();
  const { toast } = useToast();
  const { t, i18n } = useTranslation();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const userIdRef = useRef<string | null>(null);

  // Load (or reset) the builder whenever the signed-in user changes.
  useEffect(() => {
    const uid = user?.id ?? null;
    userIdRef.current = uid;
    setIsOpen(false);
    if (!uid) {
      setLines([]);
      return;
    }
    setLines(readStoredLines(uid));
  }, [user?.id]);

  const update = useCallback((updater: (prev: CartLine[]) => CartLine[]) => {
    setLines((prev) => {
      const next = updater(prev);
      writeStoredLines(userIdRef.current, next);
      return next;
    });
  }, []);

  const add = useCallback(
    (product: Product) => {
      if (!userIdRef.current) return;
      if (profile?.is_restricted) {
        toast.error(t('errors.codes.ACCOUNT_RESTRICTED'));
        return;
      }
      if (!product.is_available) {
        toast.error(t('products.unavailableToast'));
        return;
      }
      update((prev) => {
        const existing = prev.find((line) => line.productId === product.id);
        if (existing) {
          return prev.map((line) =>
            line.productId === product.id
              ? { ...line, qty: clampNumber(line.qty + 1, 1, LIMITS.CART_MAX_QTY) }
              : line,
          );
        }
        return [...prev, { productId: product.id, qty: 1 }];
      });
      toast.success(t('products.added'), localizedName(product, i18n.language));
    },
    [i18n.language, profile?.is_restricted, t, toast, update],
  );

  const setQty = useCallback(
    (productId: string, qty: number) => {
      update((prev) => {
        if (qty <= 0) return prev.filter((line) => line.productId !== productId);
        const clean = clampNumber(Math.trunc(qty), 1, LIMITS.CART_MAX_QTY);
        return prev.map((line) => (line.productId === productId ? { ...line, qty: clean } : line));
      });
    },
    [update],
  );

  const remove = useCallback(
    (productId: string) => {
      update((prev) => prev.filter((line) => line.productId !== productId));
      toast.info(t('products.removed'));
    },
    [t, toast, update],
  );

  const removeMany = useCallback(
    (productIds: string[]) => {
      const drop = new Set(productIds);
      update((prev) => prev.filter((line) => !drop.has(line.productId)));
    },
    [update],
  );

  const clear = useCallback(() => {
    update(() => []);
  }, [update]);

  const value = useMemo<CartContextValue>(() => {
    const count = lines.reduce((sum, line) => sum + line.qty, 0);
    return {
      lines,
      count,
      isOpen,
      qtyOf: (productId: string) => lines.find((line) => line.productId === productId)?.qty ?? 0,
      add,
      setQty,
      remove,
      removeMany,
      clear,
      openCart: () => setIsOpen(true),
      closeCart: () => setIsOpen(false),
      toggleCart: () => setIsOpen((open) => !open),
    };
  }, [lines, isOpen, add, setQty, remove, removeMany, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
