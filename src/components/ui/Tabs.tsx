import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TabItem<T extends string> {
  key: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
  countTone?: 'orange' | 'berry' | 'neutral';
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className,
  stretch = false,
}: {
  items: Array<TabItem<T>>;
  value: T;
  onChange: (key: T) => void;
  ariaLabel: string;
  className?: string;
  stretch?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-2xl border border-cream-200 bg-cream-200/60 p-1',
        stretch && 'flex w-full',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.key === value;
        const Icon = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.key)}
            className={cn(
              'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-bold transition-all duration-200 [&>svg]:size-4',
              stretch && 'flex-1',
              active
                ? 'bg-white text-cocoa-900 shadow-soft'
                : 'text-cocoa-500 hover:bg-white/50 hover:text-cocoa-800',
            )}
          >
            {Icon ? <Icon aria-hidden /> : null}
            <span className="whitespace-nowrap">{item.label}</span>
            {typeof item.count === 'number' && item.count > 0 ? (
              <span
                className={cn(
                  'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold leading-none',
                  item.countTone === 'berry'
                    ? 'bg-berry-500 text-white'
                    : active
                      ? 'bg-tangerine-100 text-tangerine-700'
                      : 'bg-cream-300/80 text-cocoa-600',
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
