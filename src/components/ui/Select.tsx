import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  error?: string | null;
  hint?: ReactNode;
  containerClassName?: string;
}

export function Select({
  label,
  error,
  hint,
  containerClassName,
  className,
  id,
  children,
  ...rest
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const messageId = `${selectId}-message`;

  return (
    <div className={cn('w-full', containerClassName)}>
      {label ? (
        <label htmlFor={selectId} className="mb-1.5 block text-sm font-bold text-cocoa-700">
          {label}
        </label>
      ) : null}
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            'h-12 w-full appearance-none rounded-2xl border bg-white/85 ps-4 pe-10 text-[15px] text-cocoa-900 shadow-[inset_0_1px_2px_rgba(64,47,37,0.04)] transition focus:bg-white focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-cocoa-400',
            error
              ? 'border-berry-400 focus:border-berry-400 focus:ring-berry-100'
              : 'border-cream-300 focus:border-tangerine-400 focus:ring-tangerine-100',
            className,
          )}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute inset-y-0 end-3.5 my-auto size-4 text-cocoa-400"
          aria-hidden
        />
      </div>
      {error ? (
        <p id={messageId} className="mt-1.5 text-[13px] font-semibold text-berry-600" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="mt-1.5 text-[13px] leading-relaxed text-cocoa-500">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
