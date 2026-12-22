import { BarChart3 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn, formatShortDay } from '@/lib/utils';

export interface DailyCartPoint {
  day: string;
  count: number;
}

/**
 * Lightweight, dependency-free bar chart for carts sent per day.
 * Pure CSS heights, so it stays crisp on every screen and in RTL.
 */
export function CartsBarChart({
  data,
  title,
  totalLabel,
  emptyLabel,
  className,
}: {
  data: DailyCartPoint[];
  title: string;
  totalLabel: string;
  emptyLabel: string;
  className?: string;
}) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const max = Math.max(1, ...data.map((point) => point.count));
  const hasAny = data.some((point) => point.count > 0);

  return (
    <section className={cn('rounded-4xl border border-cream-200 bg-white/85 p-5 shadow-soft sm:p-6', className)}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-tangerine-100 text-tangerine-700">
            <BarChart3 className="size-[18px]" aria-hidden />
          </span>
          <h2 className="text-base font-semibold text-cocoa-900 sm:text-lg">{title}</h2>
        </div>
        <span className="rounded-full bg-cream-200/80 px-3 py-1 text-xs font-extrabold tabular-nums text-cocoa-600">
          {totalLabel}
        </span>
      </div>

      {data.length === 0 || !hasAny ? (
        <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-3xl border border-dashed border-cream-300 bg-cream-50/60 text-center">
          <BarChart3 className="size-6 text-cocoa-300" aria-hidden />
          <p className="text-sm font-semibold text-cocoa-400">{emptyLabel}</p>
        </div>
      ) : (
        <div className="flex h-44 items-end gap-1 sm:gap-2" role="img" aria-label={title}>
          {data.map((point, index) => {
            const height = point.count > 0 ? Math.max(8, Math.round((point.count / max) * 100)) : 3;
            const isLast = index === data.length - 1;
            return (
              <div key={point.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                <div className="relative flex h-full w-full items-end justify-center">
                  <div
                    className={cn(
                      'group relative w-full max-w-7 rounded-t-lg transition-all duration-300',
                      point.count > 0
                        ? 'bg-gradient-to-t from-tangerine-500 to-honey-400 hover:from-tangerine-600 hover:to-honey-500'
                        : 'bg-cream-200',
                    )}
                    style={{ height: `${height}%` }}
                    title={`${formatShortDay(point.day, lang)} · ${point.count}`}
                  >
                    {point.count > 0 ? (
                      <span className="absolute -top-5 start-1/2 -translate-x-1/2 text-[10px] font-extrabold tabular-nums text-cocoa-500 rtl:translate-x-1/2">
                        {point.count}
                      </span>
                    ) : null}
                  </div>
                </div>
                <span
                  className={cn(
                    'w-full truncate text-center text-[10px] font-bold tabular-nums text-cocoa-400 sm:text-[11px]',
                    !isLast && index % 2 !== 0 ? 'hidden sm:block' : '',
                  )}
                >
                  {formatShortDay(point.day, lang)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
