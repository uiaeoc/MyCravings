import { UtensilsCrossed } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/** Product image with a graceful branded fallback when the URL is empty or fails to load. */
export function ProductImage({
  src,
  alt,
  className,
  iconClassName,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center bg-gradient-to-br from-tangerine-100 via-cream-200 to-honey-100 text-tangerine-400',
          className,
        )}
        role="img"
        aria-label={alt}
      >
        <UtensilsCrossed className={cn('size-9 opacity-70', iconClassName)} aria-hidden />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
