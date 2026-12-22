import { ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Outlet, useNavigate } from 'react-router-dom';
import { Splash } from '@/components/layout/Splash';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/contexts/AuthContext';

/**
 * Client-side gate for the admin area. This is only a UX guard:
 * every admin RPC re-checks `is_admin()` on the server and RLS blocks
 * admin-only table writes, so bypassing this component gets a normal user
 * nothing but errors.
 */
export function AdminRoute() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { profile, initializing, profileLoading } = useAuth();

  if (initializing || profileLoading || !profile) return <Splash />;

  if (profile.role !== 'admin') {
    return (
      <div className="pt-4">
        <EmptyState
          icon={ShieldAlert}
          tone="berry"
          title={t('admin.adminOnly')}
          body={t('errors.codes.ADMIN_ONLY')}
          action={
            <Button variant="outline" onClick={() => navigate('/')}>
              {t('user.backHome')}
            </Button>
          }
        />
      </div>
    );
  }

  return <Outlet />;
}
