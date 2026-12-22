import {
  AlertCircle,
  Check,
  Globe2,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PasswordInput } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { changeLanguage, LANGUAGES, type Language } from '@/i18n';
import { mapAuthError } from '@/lib/auth';
import { getErrorMessage } from '@/lib/errors';
import { emitDataChanged } from '@/lib/events';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { PrivacySetting } from '@/types/database';

const CARD = 'rounded-4xl border border-cream-200 bg-white/85 shadow-soft';

function SectionHeading({
  icon: Icon,
  title,
  subtitle,
  tone,
}: {
  icon: typeof Mail;
  title: string;
  subtitle: string;
  tone: string;
}) {
  return (
    <div className="flex items-start gap-3.5">
      <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl', tone)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold leading-snug text-cocoa-900">{title}</h2>
        <p className="mt-0.5 text-sm leading-relaxed text-cocoa-500">{subtitle}</p>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const { user, profile, refreshProfile, signOut } = useAuth();
  const { toast } = useToast();

  const currentLang: Language = i18n.language.startsWith('ar') ? 'ar' : 'en';
  const [switchingLang, setSwitchingLang] = useState<Language | null>(null);

  // ── Privacy ──
  const [privacy, setPrivacy] = useState<PrivacySetting>(profile?.privacy ?? 'public');
  const [privacySaving, setPrivacySaving] = useState(false);

  useEffect(() => {
    setPrivacy(profile?.privacy ?? 'public');
  }, [profile?.privacy]);

  const privacyDirty = Boolean(profile && privacy !== profile.privacy);

  const handleSavePrivacy = async () => {
    if (!user || privacySaving || !privacyDirty) return;
    setPrivacySaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ privacy })
        .eq('id', user.id);
      if (error) {
        toast.error(getErrorMessage(error, t));
        return;
      }
      await refreshProfile();
      emitDataChanged('profile');
      toast.success(t('settings.privacySaved'));
    } finally {
      setPrivacySaving(false);
    }
  };

  // ── Language ──
  const handleLanguage = async (lang: Language) => {
    if (lang === currentLang || switchingLang) return;
    setSwitchingLang(lang);
    try {
      await changeLanguage(lang);
    } finally {
      setSwitchingLang(null);
    }
  };

  // ── Password ──
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordErrors, setPasswordErrors] = useState<{
    current?: string;
    next?: string;
    confirm?: string;
    form?: string;
  }>({});
  const [passwordSaving, setPasswordSaving] = useState(false);

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (passwordSaving || !user?.email) return;
    const nextErrors: typeof passwordErrors = {};
    if (newPassword.length < 8) nextErrors.next = t('validation.passwordMin');
    if (confirmPassword !== newPassword) nextErrors.confirm = t('validation.passwordMismatch');
    setPasswordErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPasswordSaving(true);
    try {
      // Re-authenticate first when the user typed their current password.
      // (Google-only accounts have no password to confirm.)
      if (currentPassword) {
        const { error: verifyError } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });
        if (verifyError) {
          const isWrong =
            verifyError.code === 'invalid_credentials' ||
            /invalid login credentials/i.test(verifyError.message);
          setPasswordErrors({
            current: isWrong ? t('settings.wrongPassword') : mapAuthError(verifyError, t),
          });
          return;
        }
      }

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        setPasswordErrors({ form: mapAuthError(updateError, t) });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success(t('settings.passwordUpdated'));
    } catch (err) {
      setPasswordErrors({ form: mapAuthError(err, t) });
    } finally {
      setPasswordSaving(false);
    }
  };

  // ── Sign out ──
  const [signOutScope, setSignOutScope] = useState<'local' | 'global' | null>(null);
  const handleConfirmSignOut = async () => {
    if (!signOutScope) return;
    try {
      await signOut(signOutScope);
    } catch (err) {
      toast.error(getErrorMessage(err, t));
      throw err;
    }
  };

  if (!profile || !user) return null;

  const isAdmin = profile.role === 'admin';
  const privacyOptions: Array<{
    value: PrivacySetting;
    title: string;
    hint: string;
    icon: typeof Globe2;
    tone: string;
  }> = [
    {
      value: 'public',
      title: t('settings.privacyPublic'),
      hint: t('settings.privacyPublicHint'),
      icon: Globe2,
      tone: 'bg-sage-100 text-sage-700',
    },
    {
      value: 'friends',
      title: t('settings.privacyFriends'),
      hint: t('settings.privacyFriendsHint'),
      icon: Lock,
      tone: 'bg-grape-100 text-grape-700',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={t('settings.title')} subtitle={t('settings.subtitle')} />

      {/* ── Account ── */}
      <section className={cn(CARD, 'p-5 animate-fade-up sm:p-6')}>
        <SectionHeading
          icon={UserRound}
          tone="bg-tangerine-100 text-tangerine-700"
          title={t('settings.accountSection')}
          subtitle={t('settings.accountSubtitle')}
        />
        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-cream-200 bg-cream-50/70 px-4 py-3">
            <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-cocoa-400">
              <Mail className="size-3.5" aria-hidden />
              {t('settings.emailLabel')}
            </dt>
            <dd className="mt-1.5 break-all text-[15px] font-bold text-cocoa-900" dir="ltr">
              {user.email ?? t('common.notProvided')}
            </dd>
            <p className="mt-1 text-[13px] text-cocoa-500">{t('settings.emailHint')}</p>
          </div>
          <div className="rounded-2xl border border-cream-200 bg-cream-50/70 px-4 py-3">
            <dt className="text-xs font-bold uppercase tracking-wide text-cocoa-400">
              {t('settings.usernameLabel')}
            </dt>
            <dd className="mt-1.5 break-words text-[15px] font-bold text-cocoa-900" dir="ltr">
              @{profile.username}
            </dd>
            <p className="mt-1 text-[13px] text-cocoa-500">{t('settings.usernameHint')}</p>
          </div>
          <div className="rounded-2xl border border-cream-200 bg-cream-50/70 px-4 py-3">
            <dt className="text-xs font-bold uppercase tracking-wide text-cocoa-400">
              {t('settings.roleLabel')}
            </dt>
            <dd className="mt-1.5">
              <Badge tone={isAdmin ? 'orange' : 'neutral'}>
                {isAdmin ? <ShieldCheck className="size-3" aria-hidden /> : <UserRound className="size-3" aria-hidden />}
                {isAdmin ? t('profile.roleAdmin') : t('profile.roleUser')}
              </Badge>
            </dd>
          </div>
        </dl>
      </section>

      {/* ── Privacy ── */}
      <section className={cn(CARD, 'p-5 animate-fade-up sm:p-6')}>
        <SectionHeading
          icon={Lock}
          tone="bg-grape-100 text-grape-700"
          title={t('settings.privacySection')}
          subtitle={t('settings.privacySubtitle')}
        />

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('settings.privacySection')}>
          {privacyOptions.map((option) => {
            const Icon = option.icon;
            const selected = privacy === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setPrivacy(option.value)}
                className={cn(
                  'flex items-start gap-3 rounded-3xl border-2 p-4 text-start transition',
                  selected
                    ? 'border-tangerine-400 bg-tangerine-50/70 shadow-soft'
                    : 'border-cream-200 bg-white/60 hover:border-cream-300 hover:bg-white',
                )}
              >
                <span className={cn('grid size-10 shrink-0 place-items-center rounded-2xl', option.tone)}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-bold text-cocoa-900">{option.title}</span>
                    <span
                      className={cn(
                        'grid size-5 shrink-0 place-items-center rounded-full border-2 transition',
                        selected ? 'border-tangerine-600 bg-tangerine-600 text-white' : 'border-cream-300 bg-white',
                      )}
                      aria-hidden
                    >
                      {selected ? <Check className="size-3" /> : null}
                    </span>
                  </span>
                  <span className="mt-1 block text-[13px] leading-relaxed text-cocoa-500">{option.hint}</span>
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-cream-100/80 px-4 py-3 text-[13px] leading-relaxed text-cocoa-500">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-cocoa-400" aria-hidden />
          <span>{t('settings.privacyNote')}</span>
        </p>

        <div className="mt-5 flex justify-end">
          <Button
            onClick={() => void handleSavePrivacy()}
            loading={privacySaving}
            disabled={!privacyDirty}
          >
            {privacySaving ? t('settings.privacySaving') : t('settings.privacySave')}
          </Button>
        </div>
      </section>

      {/* ── Language ── */}
      <section className={cn(CARD, 'p-5 animate-fade-up sm:p-6')}>
        <SectionHeading
          icon={Languages}
          tone="bg-sky-100 text-sky-700"
          title={t('settings.languageSection')}
          subtitle={t('settings.languageSubtitle')}
        />
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('settings.languageSection')}>
          {LANGUAGES.map((lang) => {
            const selected = currentLang === lang;
            const label = lang === 'ar' ? t('lang.arabic') : t('lang.english');
            const native = lang === 'ar' ? 'العربية' : 'English';
            return (
              <button
                key={lang}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={switchingLang !== null}
                onClick={() => void handleLanguage(lang)}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-3xl border-2 px-4 py-3.5 text-start transition disabled:cursor-wait',
                  selected
                    ? 'border-tangerine-400 bg-tangerine-50/70 shadow-soft'
                    : 'border-cream-200 bg-white/60 hover:border-cream-300 hover:bg-white',
                )}
              >
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold text-cocoa-900">
                    {lang === 'ar' ? native : label}
                  </span>
                  <span className="mt-0.5 block text-[13px] font-semibold uppercase tracking-wide text-cocoa-400">
                    {lang === 'ar' ? 'RTL · ' + label : 'LTR · ' + label}
                  </span>
                </span>
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full border-2 transition',
                    selected ? 'border-tangerine-600 bg-tangerine-600 text-white' : 'border-cream-300 bg-white',
                  )}
                  aria-hidden
                >
                  {selected ? <Check className="size-3" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ── Password ── */}
      <section className={cn(CARD, 'p-5 animate-fade-up sm:p-6')}>
        <SectionHeading
          icon={KeyRound}
          tone="bg-honey-100 text-honey-600"
          title={t('settings.securitySection')}
          subtitle={t('settings.securitySubtitle')}
        />

        <form onSubmit={(e) => void handlePasswordSubmit(e)} className="mt-5 space-y-4" noValidate>
          {passwordErrors.form ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-berry-400/40 bg-berry-100/70 px-3.5 py-3 text-sm font-semibold leading-relaxed text-berry-600"
            >
              <AlertCircle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
              <span>{passwordErrors.form}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <PasswordInput
              label={t('settings.currentPassword')}
              hint={t('settings.currentPasswordHint')}
              autoComplete="current-password"
              value={currentPassword}
              disabled={passwordSaving}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (passwordErrors.current || passwordErrors.form) {
                  setPasswordErrors((prev) => ({ ...prev, current: undefined, form: undefined }));
                }
              }}
              error={passwordErrors.current}
            />
            <PasswordInput
              label={t('settings.newPassword')}
              hint={t('settings.passwordHint')}
              autoComplete="new-password"
              value={newPassword}
              disabled={passwordSaving}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (passwordErrors.next || passwordErrors.form) {
                  setPasswordErrors((prev) => ({ ...prev, next: undefined, form: undefined }));
                }
              }}
              error={passwordErrors.next}
            />
            <PasswordInput
              label={t('settings.confirmNewPassword')}
              autoComplete="new-password"
              value={confirmPassword}
              disabled={passwordSaving}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                if (passwordErrors.confirm || passwordErrors.form) {
                  setPasswordErrors((prev) => ({ ...prev, confirm: undefined, form: undefined }));
                }
              }}
              error={passwordErrors.confirm}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" loading={passwordSaving} disabled={!newPassword || !confirmPassword}>
              {passwordSaving ? t('settings.updating') : t('settings.updatePassword')}
            </Button>
          </div>
        </form>
      </section>

      {/* ── Sign out ── */}
      <section className={cn(CARD, 'p-5 animate-fade-up sm:p-6')}>
        <SectionHeading
          icon={LogOut}
          tone="bg-berry-100 text-berry-600"
          title={t('settings.signOutSection')}
          subtitle={t('settings.signOutSubtitle')}
        />
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col items-start gap-3 rounded-3xl border border-cream-200 bg-cream-50/70 p-4">
            <div>
              <p className="text-[15px] font-bold text-cocoa-900">{t('settings.signOut')}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-cocoa-500">{t('settings.signOutHint')}</p>
            </div>
            <Button variant="outline" startIcon={<LogOut />} onClick={() => setSignOutScope('local')}>
              {t('settings.signOut')}
            </Button>
          </div>
          <div className="flex flex-col items-start gap-3 rounded-3xl border border-berry-400/25 bg-berry-100/30 p-4">
            <div>
              <p className="text-[15px] font-bold text-cocoa-900">{t('settings.signOutAll')}</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-cocoa-500">{t('settings.signOutAllHint')}</p>
            </div>
            <Button
              variant="danger"
              startIcon={<LogOut />}
              onClick={() => setSignOutScope('global')}
            >
              {t('settings.signOutAll')}
            </Button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={signOutScope !== null}
        onClose={() => setSignOutScope(null)}
        onConfirm={handleConfirmSignOut}
        title={signOutScope === 'global' ? t('settings.signOutAll') : t('settings.signOut')}
        body={signOutScope === 'global' ? t('settings.signOutAllHint') : t('settings.signOutHint')}
        confirmLabel={signOutScope === 'global' ? t('settings.signOutAll') : t('settings.signOut')}
        variant="danger"
        icon={LogOut}
      />
    </div>
  );
}
