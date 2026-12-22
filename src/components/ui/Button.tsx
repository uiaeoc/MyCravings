import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'soft' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  startIcon?: ReactNode;
  endIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-tangerine-600 text-white shadow-soft hover:bg-tangerine-700 hover:shadow-glow',
  secondary: 'bg-cocoa-900 text-cream-50 shadow-soft hover:bg-cocoa-700',
  outline: 'border border-cream-300 bg-white/70 text-cocoa-700 hover:border-cocoa-200 hover:bg-cream-100',
  ghost: 'text-cocoa-600 hover:bg-cream-200/70 hover:text-cocoa-900',
  soft: 'bg-tangerine-100 text-tangerine-800 hover:bg-tangerine-200',
  danger: 'bg-berry-500 text-white shadow-soft hover:bg-berry-600',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 gap-1.5 px-3.5 text-sm',
  md: 'h-11 gap-2 px-5 text-sm',
  lg: 'h-12 gap-2 px-6 text-base',
  icon: 'size-10 p-0',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  startIcon,
  endIcon,
  fullWidth = false,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap rounded-full font-bold transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
      ) : startIcon ? (
        <span className="inline-flex shrink-0 items-center [&>svg]:size-4" aria-hidden>
          {startIcon}
        </span>
      ) : null}
      {children}
      {endIcon && !loading ? (
        <span className="inline-flex shrink-0 items-center [&>svg]:size-4" aria-hidden>
          {endIcon}
        </span>
      ) : null}
    </button>
  );
}
