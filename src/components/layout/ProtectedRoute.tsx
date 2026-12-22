import { AlertTriangle, Ban, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { Splash } from '@/components/layout/Splash';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getErrorMessage } from '@/lib/errors';

export function ProtectedRoute() {
  const { t } = useTranslation();
  const { user, profile, initializing, profileLoading, profileError, refreshProfile, signOut } = useAuth();
  const location = useLocation();
  const { toast } = useToast();
  const [refreshing, setRefreshing] = useState(false);

  if (initializing) return <Splash />;

  if (!user) {
    // Keep OAuth / email-link error parameters so the welcome page can explain what happened.
    const params = new URLSearchParams(location.search);
    const hasAuthError = params.has('error') || params.has('error_code') || params.has('error_description');
    const search = hasAuthError ? location.search : '';
    return <Navigate to={{ pathname: '/welcome', search }} replace />;
  }

  if (!profile && profileLoading) return <Splash />;

  const handleSignOut = async () => {
    try {
      await signOut('local');
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  if (profileError || !profile) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-4xl border border-cream-200 bg-cream-50 p-7 text-center shadow-soft">
          <Logo size="md" className="justify-center" />
          <span className="mx-auto mt-6 grid size-14 place-items-center rounded-3xl bg-berry-100 text-berry-600">
            <AlertTriangle className="size-7" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-semibold text-cocoa-900">{t('common.error')}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-cocoa-500">{t('errors.generic')}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              loading={refreshing}
              startIcon={<RefreshCw />}
              onClick={() => {
                setRefreshing(true);
                void refreshProfile().finally(() => setRefreshing(false));
              }}
            >
              {t('common.retry')}
            </Button>
            <Button variant="outline" onClick={() => void handleSignOut()}>
              {t('account.signOut')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (profile.is_disabled) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-4xl border border-cream-200 bg-cream-50 p-7 text-center shadow-soft animate-fade-up">
          <Logo size="md" className="justify-center" />
          <span className="mx-auto mt-6 grid size-16 place-items-center rounded-3xl bg-berry-100 text-berry-600">
            <Ban className="size-8" aria-hidden />
          </span>
          <h1 className="mt-4 text-2xl font-semibold text-cocoa-900">{t('account.disabledTitle')}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-cocoa-500">{t('account.disabledBody')}</p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              loading={refreshing}
              startIcon={<RefreshCw />}
              onClick={() => {
                setRefreshing(true);
                void refreshProfile()
                  .then((fresh) => {
                    if (fresh?.is_disabled) toast.info(t('account.disabledTitle'));
                  })
                  .finally(() => setRefreshing(false));
              }}
            >
              {t('account.refresh')}
            </Button>
            <Button variant="outline" onClick={() => void handleSignOut()}>
              {t('account.signOut')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return <Outlet />;
}
