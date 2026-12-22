import { Bell, Menu, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { Logo } from '@/components/layout/Logo';
import { useCart } from '@/contexts/CartContext';
import { useNotifications } from '@/contexts/NotificationsContext';

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const { t } = useTranslation();
  const { count, openCart } = useCart();
  const { unreadCount } = useNotifications();

  return (
    <header className="sticky top-0 z-30 border-b border-cream-200/70 bg-cream-100/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label={t('nav.openMenu')}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-cream-200 bg-white/75 text-cocoa-700 transition hover:bg-white"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <Link to="/" className="ms-1 min-w-0 rounded-xl" aria-label={t('nav.home')}>
            <Logo size="sm" />
          </Link>
        </div>

        <p className="hidden items-center gap-2 text-sm font-bold text-cocoa-400 lg:flex">
          <span className="inline-block size-1.5 rounded-full bg-tangerine-500" aria-hidden />
          {t('app.tagline')}
        </p>

        <div className="flex shrink-0 items-center gap-2">
          <LanguageSwitcher className="hidden sm:inline-flex" size="sm" />

          <Link
            to="/activity"
            aria-label={t('nav.activity')}
            className="relative grid size-10 place-items-center rounded-full border border-cream-200 bg-white/75 text-cocoa-600 transition hover:bg-white hover:text-cocoa-900"
          >
            <Bell className="size-[18px]" aria-hidden />
            {unreadCount > 0 ? (
              <span className="absolute -end-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-berry-500 px-1 text-[10px] font-extrabold leading-none text-white ring-2 ring-cream-100">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={openCart}
            aria-label={t('cart.open')}
            className="relative inline-flex h-10 items-center gap-2 rounded-full bg-tangerine-600 px-3.5 text-sm font-bold text-white shadow-soft transition hover:bg-tangerine-700 hover:shadow-glow"
          >
            <ShoppingBag className="size-[18px]" aria-hidden />
            <span className="hidden md:inline">{t('cart.title')}</span>
            {count > 0 ? (
              <span className="grid h-5 min-w-5 place-items-center rounded-full bg-white px-1.5 text-[11px] font-extrabold leading-none text-tangerine-700">
                {count > 99 ? '99+' : count}
              </span>
            ) : null}
          </button>
        </div>
      </div>
    </header>
  );
}
