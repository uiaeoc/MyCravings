import {
  CalendarDays,
  ExternalLink,
  Globe2,
  Heart,
  Inbox,
  Lock,
  Pencil,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { EditProfileModal } from '@/components/profile/EditProfileModal';
import { Avatar } from '@/components/ui/Avatar';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { DATA_CHANGED_EVENT } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { cn, formatDate } from '@/lib/utils';
import type { MyStats } from '@/types/database';

interface StatCard {
  key: keyof MyStats;
  labelKey: string;
  icon: LucideIcon;
  bubble: string;
}

const STAT_CARDS: StatCard[] = [
  { key: 'wishlist_count', labelKey: 'profile.statsWishlist', icon: Heart, bubble: 'bg-berry-100 text-berry-600' },
  { key: 'friends_count', labelKey: 'profile.statsFriends', icon: Users, bubble: 'bg-tangerine-100 text-tangerine-700' },
  { key: 'carts_sent', labelKey: 'profile.statsSent', icon: Send, bubble: 'bg-honey-100 text-honey-600' },
  { key: 'carts_received', labelKey: 'profile.statsReceived', icon: Inbox, bubble: 'bg-sky-100 text-sky-700' },
];

export function ProfilePage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [editOpen, setEditOpen] = useState(false);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const lang = i18n.language;

  const loadStats = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_my_stats');
    if (error || !data) {
      setStatsError(true);
      setStatsLoading(false);
      return;
    }
    setStats(data);
    setStatsError(false);
    setStatsLoading(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatsLoading(true);
    void loadStats().finally(() => {
      if (cancelled) return;
    });
    return () => {
      cancelled = true;
    };
  }, [loadStats]);

  // Keep the counters in sync with actions taken elsewhere in the app.
  useEffect(() => {
    const onDataChanged = (event: Event) => {
      const scopes = (event as CustomEvent<{ scopes?: string[] }>).detail?.scopes ?? [];
      if (scopes.some((scope) => ['friends', 'carts', 'wishlist', 'profile'].includes(scope))) {
        void loadStats();
      }
    };
    window.addEventListener(DATA_CHANGED_EVENT, onDataChanged);
    return () => window.removeEventListener(DATA_CHANGED_EVENT, onDataChanged);
  }, [loadStats]);

  const isAdmin = profile?.role === 'admin';
  const isPrivate = profile?.privacy === 'friends';

  const privacyBadge = useMemo(
    () => (
      <Badge tone={isPrivate ? ('grape' as BadgeTone) : ('sage' as BadgeTone)}>
        {isPrivate ? <Lock className="size-3" aria-hidden /> : <Globe2 className="size-3" aria-hidden />}
        {isPrivate ? t('profile.privacyFriends') : t('profile.privacyPublic')}
      </Badge>
    ),
    [isPrivate, t],
  );

  if (!profile) return null;

  return (
    <div className="space-y-6">
      {/* ── Profile hero ── */}
      <section className="relative overflow-hidden rounded-4xl border border-cream-200 bg-white/90 shadow-soft animate-fade-up">
        <div className="relative h-32 overflow-hidden bg-gradient-to-br from-tangerine-200 via-honey-100 to-cream-100 sm:h-40">
          <div className="bg-dots-soft pointer-events-none absolute inset-0 opacity-60" aria-hidden />
          <div className="pointer-events-none absolute -end-10 -top-16 size-52 rounded-full bg-tangerine-300/40 blur-2xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-20 start-1/4 size-48 rounded-full bg-white/50 blur-2xl" aria-hidden />
          <Sparkles className="absolute end-8 top-6 size-6 rotate-12 text-tangerine-500/70" aria-hidden />
          <Heart className="absolute end-24 top-12 size-4 -rotate-12 fill-berry-400/60 text-berry-400/60" aria-hidden />
        </div>

        <div className="relative z-10 px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-4">
            <Avatar
              src={profile.avatar_url}
              name={profile.username}
              size="xl"
              className="-mt-14 rounded-full text-5xl shadow-lift ring-4 ring-white sm:-mt-16"
            />

            <div className="flex flex-wrap items-center gap-2 pb-1">
              <Button startIcon={<Pencil />} onClick={() => setEditOpen(true)}>
                {t('profile.editProfile')}
              </Button>
              <Button
                variant="outline"
                startIcon={<ExternalLink />}
                onClick={() => navigate(`/u/${profile.username}`)}
              >
                {t('profile.viewPublic')}
              </Button>
            </div>
          </div>

          <div className="mt-4 min-w-0">
            <h1 className="break-words font-display text-[1.9rem] font-bold leading-tight text-cocoa-900 sm:text-4xl">
              @{profile.username}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Badge tone={isAdmin ? 'orange' : 'neutral'}>
                {isAdmin ? <ShieldCheck className="size-3" aria-hidden /> : <UserRound className="size-3" aria-hidden />}
                {isAdmin ? t('profile.roleAdmin') : t('profile.roleUser')}
              </Badge>
              {privacyBadge}
              <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-cocoa-400">
                <CalendarDays className="size-3.5" aria-hidden />
                {t('profile.memberSince', { date: formatDate(profile.created_at, lang) })}
              </span>
            </div>
          </div>

          <div className="mt-5 rounded-3xl border border-cream-200 bg-cream-50/80 px-4 py-3.5">
            {profile.bio.trim() ? (
              <p className="whitespace-pre-line text-[15px] leading-relaxed text-cocoa-700" dir="auto">
                {profile.bio}
              </p>
            ) : (
              <p className="text-[15px] italic leading-relaxed text-cocoa-400">{t('profile.bioEmpty')}</p>
            )}
          </div>
        </div>
      </section>

      {/* ── Stats ── */}
      <section aria-label={t('profile.title')}>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {STAT_CARDS.map((card, index) => {
            const Icon = card.icon;
            const value = stats ? stats[card.key] : null;
            return (
              <div
                key={card.key}
                className="flex animate-fade-up items-center gap-3.5 rounded-3xl border border-cream-200 bg-white/85 p-4 shadow-soft sm:p-5"
                style={{ animationDelay: `${index * 60}ms` }}
              >
                <span className={cn('grid size-12 shrink-0 place-items-center rounded-2xl', card.bubble)}>
                  <Icon className="size-[22px]" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-2xl font-bold leading-none tabular-nums text-cocoa-900">
                    {statsLoading ? <Skeleton className="h-6 w-10" /> : statsError || value === null ? '—' : value}
                  </p>
                  <p className="mt-1.5 truncate text-[13px] font-bold text-cocoa-500">{t(card.labelKey)}</p>
                </div>
              </div>
            );
          })}
        </div>

        {statsError ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-berry-400/30 bg-berry-100/50 px-4 py-2.5 text-sm font-semibold text-berry-600">
            <span>{t('profile.loadError')}</span>
            <Button
              size="sm"
              variant="outline"
              startIcon={<RefreshCw />}
              onClick={() => {
                setStatsLoading(true);
                void loadStats();
              }}
            >
              {t('common.retry')}
            </Button>
          </div>
        ) : null}
      </section>

      <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} />
    </div>
  );
}
