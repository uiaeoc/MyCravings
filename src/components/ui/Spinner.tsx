import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-cocoa-500" role="status">
      <Loader2 className={cn('size-5 animate-spin text-tangerine-600', className)} aria-hidden />
      {label ? <span className="text-sm font-semibold">{label}</span> : <span className="sr-only">Loading</span>}
    </span>
  );
}

export function FullPageLoader({ label }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner className="size-8" label={label} />
    </div>
  );
}
