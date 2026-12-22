import { ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router-dom';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { useAuth } from '@/contexts/AuthContext';

export function AppShell() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [restrictionDismissed, setRestrictionDismissed] = useState(false);

  return (
    <div className="min-h-dvh">
      <Sidebar mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />

      <div className="flex min-h-dvh flex-col lg:ps-[276px]">
        <Topbar onOpenMenu={() => setMobileOpen(true)} />

        {profile?.is_restricted && !restrictionDismissed ? (
          <div className="border-b border-honey-400/40 bg-honey-100">
            <div className="mx-auto flex w-full max-w-6xl items-start gap-3 px-4 py-3 sm:items-center sm:px-6 lg:px-8">
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-honey-600 sm:mt-0" aria-hidden />
              <p className="flex-1 text-sm font-bold leading-relaxed text-cocoa-800">{t('restricted.banner')}</p>
              <button
                type="button"
                onClick={() => setRestrictionDismissed(true)}
                aria-label={t('restricted.dismiss')}
                className="grid size-8 shrink-0 place-items-center rounded-full text-cocoa-500 transition hover:bg-white/60 hover:text-cocoa-900"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <CartDrawer />
    </div>
  );
}
