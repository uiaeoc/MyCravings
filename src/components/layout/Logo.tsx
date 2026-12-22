import { Heart } from 'lucide-react';
import { cn } from '@/lib/utils';

const MARK_SIZES = {
  sm: 'size-9 rounded-xl [&>svg]:size-4',
  md: 'size-11 rounded-2xl [&>svg]:size-5',
  lg: 'size-16 rounded-[1.4rem] [&>svg]:size-8',
} as const;

const TEXT_SIZES = {
  sm: 'text-lg',
  md: 'text-2xl',
  lg: 'text-4xl',
} as const;

export function LogoMark({
  size = 'md',
  className,
}: {
  size?: keyof typeof MARK_SIZES;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center bg-gradient-to-br from-tangerine-400 via-tangerine-500 to-tangerine-700 text-cream-50 shadow-glow',
        MARK_SIZES[size],
        className,
      )}
      aria-hidden
    >
      <Heart className="fill-current" strokeWidth={0} />
    </span>
  );
}

export function Logo({
  size = 'md',
  tone = 'dark',
  withText = true,
  className,
}: {
  size?: keyof typeof MARK_SIZES;
  tone?: 'dark' | 'light';
  withText?: boolean;
  className?: string;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      {withText ? (
        <span
          className={cn(
            'font-display font-bold leading-none tracking-tight',
            TEXT_SIZES[size],
            tone === 'light' ? 'text-cream-50' : 'text-cocoa-900',
          )}
        >
          My Cravings
        </span>
      ) : null}
    </span>
  );
}
