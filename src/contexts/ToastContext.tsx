import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronRight,
  Info,
  Loader2,
  X,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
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
import { cn } from '@/lib/utils';

export type ToastVariant = 'info' | 'success' | 'error' | 'warning' | 'notification';

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
  variant?: 'primary' | 'ghost' | 'danger';
}

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** Milliseconds before auto-dismiss. `null` keeps the toast until dismissed. */
  duration?: number | null;
  actions?: ToastAction[];
  /** When provided the toast body becomes clickable (used for "open page" toasts). */
  onClick?: () => void;
}

interface ToastItem extends ToastOptions {
  id: string;
  variant: ToastVariant;
}

/**
 * The main `toast()` function is also callable with shortcuts, so both styles work:
 *   toast({ title: 'Saved', variant: 'success' })
 *   toast.success('Saved')
 */
export interface ToastFn {
  (options: ToastOptions): string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  notification: (options: Omit<ToastOptions, 'variant'>) => string;
}

interface ToastContextValue {
  toast: ToastFn;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLES: Record<ToastVariant, { icon: LucideIcon; bubble: string }> = {
  info: { icon: Info, bubble: 'bg-sky-100 text-sky-700' },
  success: { icon: CheckCircle2, bubble: 'bg-sage-100 text-sage-700' },
  error: { icon: XCircle, bubble: 'bg-berry-100 text-berry-600' },
  warning: { icon: AlertTriangle, bubble: 'bg-honey-100 text-honey-600' },
  notification: { icon: Bell, bubble: 'bg-tangerine-100 text-tangerine-700' },
};

const MAX_VISIBLE = 4;

function defaultDuration(item: ToastItem): number {
  if (item.duration !== undefined) return item.duration ?? 0;
  if (item.variant === 'error') return 7000;
  if (item.actions && item.actions.length > 0) return 14000;
  return 4500;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((options: ToastOptions) => {
    counter.current += 1;
    const id = `toast-${Date.now()}-${counter.current}`;
    const item: ToastItem = { ...options, id, variant: options.variant ?? 'info' };
    setToasts((prev) => [...prev.slice(-(MAX_VISIBLE - 1)), item]);
    return id;
  }, []);

  const value = useMemo<ToastContextValue>(() => {
    const success = (title: string, description?: string) => toast({ title, description, variant: 'success' });
    const error = (title: string, description?: string) => toast({ title, description, variant: 'error' });
    const info = (title: string, description?: string) => toast({ title, description, variant: 'info' });
    const warning = (title: string, description?: string) => toast({ title, description, variant: 'warning' });
    const notification = (options: Omit<ToastOptions, 'variant'>) =>
      toast({ ...options, variant: 'notification' });

    const callable = ((options: ToastOptions) => toast(options)) as ToastFn;
    callable.success = success;
    callable.error = error;
    callable.info = info;
    callable.warning = warning;
    callable.notification = notification;

    return { toast: callable, success, error, info, dismiss };
  }, [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 top-3 z-[120] flex flex-col items-center gap-2.5 px-3 sm:px-4"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => (
            <ToastCard key={item.id} item={item} onDismiss={dismiss} />
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const { t } = useTranslation();
  const [paused, setPaused] = useState(false);
  const [pendingAction, setPendingAction] = useState<number | null>(null);
  const style = VARIANT_STYLES[item.variant];
  const Icon = style.icon;
  const duration = defaultDuration(item);
  const clickable = Boolean(item.onClick);

  useEffect(() => {
    if (paused || pendingAction !== null || duration <= 0) return;
    const timer = window.setTimeout(() => onDismiss(item.id), duration);
    return () => window.clearTimeout(timer);
  }, [paused, pendingAction, duration, item.id, onDismiss]);

  const runAction = async (action: ToastAction, index: number) => {
    if (pendingAction !== null) return;
    setPendingAction(index);
    try {
      await action.onClick();
    } catch {
      // Callers surface their own error toast; keep this toast open so the user can retry.
      setPendingAction(null);
      return;
    }
    setPendingAction(null);
    onDismiss(item.id);
  };

  const body = (
    <>
      <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-2xl', style.bubble)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 text-start">
        <span className="block font-display text-[15px] font-semibold leading-snug text-cocoa-900">
          {item.title}
        </span>
        {item.description ? (
          <span className="mt-0.5 block text-sm leading-relaxed text-cocoa-600">{item.description}</span>
        ) : null}
      </span>
      {clickable ? (
        <ChevronRight className="mt-1 size-4 shrink-0 text-cocoa-400 rtl:rotate-180" aria-hidden />
      ) : null}
    </>
  );

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -28, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -18, scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="pointer-events-auto w-full max-w-sm"
      role={item.variant === 'error' ? 'alert' : 'status'}
    >
      <div className="rounded-3xl border border-cream-200 bg-white/95 p-3.5 shadow-lift backdrop-blur-md">
        <div className="flex items-start gap-3">
          {clickable ? (
            <button
              type="button"
              onClick={() => {
                onDismiss(item.id);
                item.onClick?.();
              }}
              className="flex min-w-0 flex-1 items-start gap-3 rounded-2xl text-start transition hover:opacity-80"
            >
              {body}
            </button>
          ) : (
            <div className="flex min-w-0 flex-1 items-start gap-3">{body}</div>
          )}
          <button
            type="button"
            onClick={() => onDismiss(item.id)}
            className="-me-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-cocoa-400 transition hover:bg-cream-100 hover:text-cocoa-700"
            aria-label={t('common.dismiss')}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        {item.actions && item.actions.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 ps-12">
            {item.actions.map((action, index) => {
              const busy = pendingAction === index;
              const actionVariant = action.variant ?? 'primary';
              return (
                <button
                  key={action.label}
                  type="button"
                  disabled={pendingAction !== null}
                  onClick={() => void runAction(action, index)}
                  className={cn(
                    'inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60',
                    actionVariant === 'primary' &&
                      'bg-tangerine-600 text-white shadow-soft hover:bg-tangerine-700',
                    actionVariant === 'ghost' &&
                      'border border-cream-300 bg-cream-50 text-cocoa-700 hover:bg-cream-100',
                    actionVariant === 'danger' &&
                      'border border-berry-400/50 bg-berry-100 text-berry-600 hover:bg-berry-400/25',
                  )}
                >
                  {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
                  {action.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    </motion.div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
