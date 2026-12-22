import { useEffect, useState } from 'react';
import { avatarLetter, cn } from '@/lib/utils';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZES: Record<AvatarSize, string> = {
  xs: 'size-7 text-[11px]',
  sm: 'size-9 text-sm',
  md: 'size-12 text-lg',
  lg: 'size-20 text-3xl',
  xl: 'size-28 text-5xl',
};

export function Avatar({
  src,
  name,
  size = 'md',
  className,
}: {
  src?: string | null;
  name: string;
  size?: AvatarSize;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  const showImage = Boolean(src) && !failed;

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-tangerine-200 via-honey-100 to-cream-200 font-display font-bold text-tangerine-800 ring-2 ring-white/80',
        SIZES[size],
        className,
      )}
      aria-hidden={showImage ? undefined : true}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={name}
          loading="lazy"
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{avatarLetter(name)}</span>
      )}
    </span>
  );
}
