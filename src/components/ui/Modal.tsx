import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

const SIZES: Record<ModalSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-2xl',
  '2xl': 'sm:max-w-3xl',
};

// Shared across every modal so stacked dialogs don't unlock scrolling early.
const scrollLock = { count: 0 };

function useBodyScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    if (scrollLock.count === 0) document.body.style.overflow = 'hidden';
    scrollLock.count += 1;
    return () => {
      scrollLock.count = Math.max(0, scrollLock.count - 1);
      if (scrollLock.count === 0) document.body.style.overflow = '';
    };
  }, [active]);
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
  closeOnBackdrop?: boolean;
  hideClose?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'lg',
  closeOnBackdrop = true,
  hideClose = false,
}: ModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
    };
    document.addEventListener('keydown', handleKey);
    const focusTimer = window.setTimeout(() => dialogRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('keydown', handleKey);
      window.clearTimeout(focusTimer);
      previousFocus?.focus?.();
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[100] overflow-y-auto" key="modal">
          <motion.div
            className="fixed inset-0 bg-cocoa-900/45 backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => {
              if (closeOnBackdrop) onCloseRef.current();
            }}
            aria-hidden
          />
          <div className="pointer-events-none flex min-h-full items-center justify-center p-3 sm:p-6">
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={description ? descriptionId : undefined}
              initial={{ opacity: 0, y: 22, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className={cn(
                'pointer-events-auto relative flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-4xl border border-cream-200 bg-cream-50 shadow-lift focus:outline-none sm:max-h-[calc(100dvh-3rem)]',
                SIZES[size],
              )}
            >
              <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5 sm:px-6 sm:pt-6">
                <div className="min-w-0">
                  <h2 id={titleId} className="text-xl font-semibold leading-snug text-cocoa-900 sm:text-2xl">
                    {title}
                  </h2>
                  {description ? (
                    <p id={descriptionId} className="mt-1 text-sm leading-relaxed text-cocoa-500">
                      {description}
                    </p>
                  ) : null}
                </div>
                {!hideClose ? (
                  <button
                    type="button"
                    onClick={() => onCloseRef.current()}
                    aria-label={t('common.close')}
                    className="-me-1.5 -mt-1 grid size-9 shrink-0 place-items-center rounded-full text-cocoa-400 transition hover:bg-cream-200 hover:text-cocoa-800"
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                ) : null}
              </div>

              <div className="scrollbar-thin-soft min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>

              {footer ? (
                <div className="flex flex-col-reverse gap-2 border-t border-cream-200 bg-white/60 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                  {footer}
                </div>
              ) : null}
            </motion.div>
          </div>
        </div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
