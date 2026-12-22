import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type BadgeTone = 'neutral' | 'orange' | 'sage' | 'berry' | 'honey' | 'sky' | 'grape' | 'cocoa' | 'white';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-cream-200 text-cocoa-700',
  orange: 'bg-tangerine-100 text-tangerine-800',
  sage: 'bg-sage-100 text-sage-700',
  berry: 'bg-berry-100 text-berry-600',
  honey: 'bg-honey-100 text-honey-600',
  sky: 'bg-sky-100 text-sky-700',
  grape: 'bg-grape-100 text-grape-700',
  cocoa: 'bg-cocoa-800 text-cream-50',
  white: 'bg-white/90 text-cocoa-700 shadow-soft',
};

export function Badge({
  tone = 'neutral',
  children,
  className,
  icon,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-extrabold leading-none [&>svg]:size-3.5',
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}

export const CART_STATUS_TONE: Record<string, BadgeTone> = {
  pending: 'honey',
  accepted: 'sage',
  declined: 'berry',
  completed: 'sky',
};
