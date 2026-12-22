import { useTranslation } from 'react-i18next';
import { Badge, CART_STATUS_TONE } from '@/components/ui/Badge';
import type { CartStatus } from '@/types/database';

export function CartStatusBadge({ status, className }: { status: CartStatus; className?: string }) {
  const { t } = useTranslation();
  return (
    <Badge tone={CART_STATUS_TONE[status] ?? 'neutral'} className={className}>
      {t(`carts.status.${status}`)}
    </Badge>
  );
}
