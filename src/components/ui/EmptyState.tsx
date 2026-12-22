import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Tone = 'cream' | 'orange' | 'berry' | 'sage' | 'honey' | 'sky';

const TONES: Record<Tone, string> = {
  cream: 'bg-cream-200 text-cocoa-500',
  orange: 'bg-tangerine-100 text-tangerine-700',
  berry: 'bg-berry-100 text-berry-600',
  sage: 'bg-sage-100 text-sage-700',
  honey: 'bg-honey-100 text-honey-600',
  sky: 'bg-sky-100 text-sky-700',
};

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  tone = 'cream',
  className,
}: {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-4xl border border-dashed border-cream-300 bg-white/60 px-6 py-12 text-center animate-fade-up',
        className,
      )}
    >
      <span className={cn('mb-4 grid size-16 place-items-center rounded-3xl', TONES[tone])}>
        <Icon className="size-8" aria-hidden />
      </span>
      <h3 className="text-xl font-semibold text-cocoa-900">{title}</h3>
      {body ? <p className="mt-2 max-w-md text-[15px] leading-relaxed text-cocoa-500">{body}</p> : null}
      {action ? <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div> : null}
    </div>
  );
}
