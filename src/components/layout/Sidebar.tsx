import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell,
  Compass,
  Heart,
  Home,
  Inbox,
  LogOut,
  Send,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, useLocation } from 'react-router-dom';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { Logo } from '@/components/layout/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useToast } from '@/contexts/ToastContext';
import { useSidebarBadges } from '@/hooks/useSidebarBadges';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';

interface NavEntry {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: number;
}

function NavItem({ entry, onNavigate }: { entry: NavEntry; onNavigate?: () => void }) {
  const Icon = entry.icon;
  const badge = entry.badge ?? 0;

  return (
    <li>
      <NavLink
        to={entry.to}
        end={entry.end}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            'group flex items-center gap-3 rounded-2xl px-3 py-2 text-[15px] font-bold transition-all duration-200',
            isActive
              ? 'bg-tangerine-100 text-tangerine-800 shadow-[inset_0_0_0_1px_rgba(230,103,44,0.2)]'
              : 'text-cocoa-600 hover:bg-cream-200/70 hover:text-cocoa-900',
          )
        }
      >
        {({ isActive }) => (
          <>
            <span
              className={cn(
                'grid size-8 shrink-0 place-items-center rounded-xl transition-all duration-200',
                isActive
                  ? 'bg-tangerine-600 text-white shadow-soft'
                  : 'bg-cream-200/70 text-cocoa-500 group-hover:bg-white group-hover:text-cocoa-800',
              )}
            >
              <Icon className="size-[18px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
            {badge > 0 ? (
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-berry-500 px-1.5 text-[11px] font-extrabold leading-none text-white">
                {badge > 99 ? '99+' : badge}
              </span>
            ) : null}
          </>
        )}
      </NavLink>
    </li>
  );
}

function SidebarContent({
  onNavigate,
  showClose,
  onClose,
}: {
  onNavigate?: () => void;
  showClose?: boolean;
  onClose?: () => void;
}) {
  const { t } = useTranslation();
  const { profile, signOut } = useAuth();
  const { unreadCount } = useNotifications();
  const { toast } = useToast();
  const badges = useSidebarBadges();
  const isAdmin = profile?.role === 'admin';

  const mainItems: NavEntry[] = [
    { to: '/', label: t('nav.home'), icon: Home, end: true },
    { to: '/discover', label: t('nav.discover'), icon: Compass },
    { to: '/wishlist', label: t('nav.wishlist'), icon: Heart, badge: badges.wishlist },
    { to: '/friends', label: t('nav.friends'), icon: Users, badge: badges.friendRequests },
    { to: '/carts/received', label: t('nav.receivedCarts'), icon: Inbox, badge: badges.pendingCarts },
    { to: '/carts/sent', label: t('nav.sentCarts'), icon: Send },
    { to: '/activity', label: t('nav.activity'), icon: Bell, badge: unreadCount },
    { to: '/profile', label: t('nav.profile'), icon: UserRound },
  ];

  const handleSignOut = async () => {
    try {
      await signOut('local');
    } catch (err) {
      toast.error(getErrorMessage(err, t));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 px-5 pb-4 pt-6">
        <NavLink to="/" onClick={onNavigate} aria-label={t('nav.home')} className="rounded-2xl">
          <Logo size="md" />
        </NavLink>
        {showClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('nav.closeMenu')}
            className="grid size-10 place-items-center rounded-full text-cocoa-500 transition hover:bg-cream-200 hover:text-cocoa-900"
          >
            <X className="size-5" aria-hidden />
          </button>
        ) : null}
      </div>

      <nav aria-label={t('nav.main')} className="scrollbar-thin-soft min-h-0 flex-1 overflow-y-auto px-4 pb-4">
        <ul className="space-y-1">
          {mainItems.map((entry) => (
            <NavItem key={entry.to} entry={entry} onNavigate={onNavigate} />
          ))}
        </ul>

        {isAdmin ? (
          <div className="mt-5">
            <p className="mb-1.5 px-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-cocoa-400">
              {t('nav.admin')}
            </p>
            <ul className="space-y-1">
              <NavItem
                entry={{ to: '/admin', label: t('nav.adminPanel'), icon: ShieldCheck }}
                onNavigate={onNavigate}
              />
            </ul>
          </div>
        ) : null}
      </nav>

      <div className="space-y-3 border-t border-cream-200 bg-white/40 p-4">
        <ul>
          <NavItem entry={{ to: '/settings', label: t('nav.settings'), icon: Settings }} onNavigate={onNavigate} />
        </ul>

        {showClose ? (
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-xs font-bold text-cocoa-400">{t('lang.label')}</span>
            <LanguageSwitcher size="sm" />
          </div>
        ) : null}

        <div className="flex items-center gap-3 rounded-2xl border border-cream-200 bg-white/80 p-2.5">
          <NavLink
            to="/profile"
            onClick={onNavigate}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl transition hover:opacity-80"
          >
            <Avatar src={profile?.avatar_url} name={profile?.username ?? '?'} size="sm" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-extrabold text-cocoa-900">
                @{profile?.username ?? '…'}
              </span>
              <span className="block text-[11px] font-bold text-cocoa-400">
                {isAdmin ? t('profile.roleAdmin') : t('profile.roleUser')}
              </span>
            </span>
          </NavLink>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            aria-label={t('nav.signOut')}
            title={t('nav.signOut')}
            className="grid size-9 shrink-0 place-items-center rounded-xl text-cocoa-400 transition hover:bg-berry-100 hover:text-berry-600"
          >
            <LogOut className="size-[18px] rtl:rotate-180" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}

export function Sidebar({ mobileOpen, onCloseMobile }: { mobileOpen: boolean; onCloseMobile: () => void }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const isRtl = i18n.dir() === 'rtl';

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    onCloseMobile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search]);

  // Close on Escape.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseMobile();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  return (
    <>
      <aside className="fixed inset-y-0 start-0 z-40 hidden w-[276px] border-e border-cream-200 bg-cream-50/90 backdrop-blur-md lg:block">
        <SidebarContent />
      </aside>

      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" key="mobile-sidebar">
            <motion.div
              className="absolute inset-0 bg-cocoa-900/45 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              aria-hidden
            />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label={t('nav.main')}
              initial={{ x: isRtl ? '100%' : '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: isRtl ? '100%' : '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="absolute inset-y-0 start-0 flex w-[292px] max-w-[86vw] flex-col bg-cream-50 shadow-lift"
            >
              <SidebarContent onNavigate={onCloseMobile} showClose onClose={onCloseMobile} />
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
