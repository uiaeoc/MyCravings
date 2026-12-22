import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, LinkIcon, MailCheck } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { Logo } from '@/components/layout/Logo';
import { Splash } from '@/components/layout/Splash';
import { Button } from '@/components/ui/Button';
import { Input, PasswordInput } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { mapAuthError } from '@/lib/auth';
import { appUrl } from '@/lib/redirect';
import { supabase } from '@/lib/supabase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const { user, initializing } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirmPassword?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Expired-link view
  const [email, setEmail] = useState('');
  const [resendError, setResendError] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  const redirectTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(redirectTimer.current), []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFormError(null);
    const errors: typeof fieldErrors = {};
    if (!password) errors.password = t('validation.required');
    else if (password.length < 8) errors.password = t('validation.passwordMin');
    if (!confirmPassword) errors.confirmPassword = t('validation.required');
    else if (confirmPassword !== password) errors.confirmPassword = t('validation.passwordMismatch');
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setFormError(mapAuthError(error, t));
        return;
      }
      setSaved(true);
      toast.success(t('settings.passwordUpdated'));
      redirectTimer.current = window.setTimeout(() => navigate('/', { replace: true }), 1300);
    } catch (error) {
      setFormError(mapAuthError(error, t));
    } finally {
      setSaving(false);
    }
  };

  const handleResend = async (event: FormEvent) => {
    event.preventDefault();
    if (resending) return;
    setResendError(null);
    const clean = email.trim();
    if (!EMAIL_RE.test(clean)) {
      setResendError(t('auth.errors.invalidEmail'));
      return;
    }
    setResending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(clean, {
        redirectTo: appUrl('/reset-password'),
      });
      if (error) {
        setResendError(mapAuthError(error, t));
        return;
      }
      setResent(true);
    } catch (error) {
      setResendError(mapAuthError(error, t));
    } finally {
      setResending(false);
    }
  };

  if (initializing) return <Splash />;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <div className="pointer-events-none absolute -start-24 -top-24 size-80 rounded-full bg-tangerine-200/45 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 -end-24 size-96 rounded-full bg-honey-100/80 blur-3xl" aria-hidden />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pb-2 pt-5 sm:px-6">
        <Logo size="md" />
        <LanguageSwitcher />
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="w-full max-w-md rounded-4xl border border-cream-200 bg-cream-50/95 p-6 shadow-lift animate-fade-up sm:p-8">
          {saved ? (
            <div className="text-center" role="status">
              <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-sage-100 text-sage-700">
                <CheckCircle2 className="size-8" aria-hidden />
              </span>
              <h1 className="mt-5 text-2xl font-semibold text-cocoa-900">{t('settings.passwordUpdated')}</h1>
              <p className="mt-2 text-[15px] text-cocoa-500">{t('auth.resetSuccess')}</p>
            </div>
          ) : user ? (
            <div>
              <span className="grid size-12 place-items-center rounded-2xl bg-tangerine-100 text-tangerine-700">
                <KeyRound className="size-6" aria-hidden />
              </span>
              <h1 className="mt-4 text-[1.75rem] font-semibold leading-tight text-cocoa-900">
                {t('auth.resetTitle')}
              </h1>
              <p className="mt-1.5 text-[15px] leading-relaxed text-cocoa-500">{t('auth.resetSub')}</p>

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4" noValidate>
                <PasswordInput
                  label={t('auth.password')}
                  placeholder={t('auth.newPasswordPlaceholder')}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }}
                  error={fieldErrors.password}
                  hint={t('auth.passwordHint')}
                  autoFocus
                />
                <PasswordInput
                  label={t('auth.confirmPassword')}
                  placeholder={t('auth.confirmPasswordPlaceholder')}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (fieldErrors.confirmPassword)
                      setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                  }}
                  error={fieldErrors.confirmPassword}
                />
                {formError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-berry-400/40 bg-berry-100/70 px-3.5 py-3 text-sm font-semibold leading-relaxed text-berry-600"
                  >
                    <AlertCircle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
                    <span>{formError}</span>
                  </div>
                ) : null}
                <Button type="submit" size="lg" fullWidth loading={saving}>
                  {saving ? t('auth.resetSaving') : t('auth.resetSubmit')}
                </Button>
              </form>
            </div>
          ) : (
            <div>
              <span className="grid size-12 place-items-center rounded-2xl bg-honey-100 text-honey-600">
                <LinkIcon className="size-6" aria-hidden />
              </span>
              <h1 className="mt-4 text-[1.75rem] font-semibold leading-tight text-cocoa-900">
                {t('auth.resetExpiredTitle')}
              </h1>
              <p className="mt-1.5 text-[15px] leading-relaxed text-cocoa-500">{t('auth.resetExpiredBody')}</p>

              {resent ? (
                <div
                  role="status"
                  className="mt-6 flex items-start gap-3 rounded-2xl border border-sage-400/50 bg-sage-100/80 p-4 text-sm font-semibold leading-relaxed text-sage-700"
                >
                  <MailCheck className="mt-0.5 size-5 shrink-0" aria-hidden />
                  <span>{t('auth.forgotSent')}</span>
                </div>
              ) : (
                <form onSubmit={(e) => void handleResend(e)} className="mt-6 space-y-4" noValidate>
                  <Input
                    label={t('auth.email')}
                    type="email"
                    placeholder={t('auth.emailPlaceholder')}
                    autoComplete="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={resendError}
                    autoFocus
                  />
                  <Button type="submit" size="lg" fullWidth loading={resending}>
                    {resending ? t('auth.resetRequesting') : t('auth.resetRequest')}
                  </Button>
                </form>
              )}
            </div>
          )}

          <div className="mt-6 border-t border-cream-200 pt-4 text-center">
            <Link
              to="/welcome"
              className="inline-flex items-center gap-1.5 text-sm font-extrabold text-tangerine-700 underline-offset-2 hover:underline"
            >
              <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
              {t('auth.resetBack')}
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
