import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CakeSlice,
  CheckCircle2,
  Cookie,
  CupSoda,
  Heart,
  Lollipop,
  MailCheck,
  PartyPopper,
  Send,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { Logo, LogoMark } from '@/components/layout/Logo';
import { Button } from '@/components/ui/Button';
import { Input, PasswordInput } from '@/components/ui/Input';
import { useAuth } from '@/contexts/AuthContext';
import { mapAuthError, signInWithIdentifier } from '@/lib/auth';
import { USERNAME_PATTERN } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';

type Mode = 'signin' | 'signup' | 'forgot';
type UsernameStatus = 'idle' | 'invalid' | 'checking' | 'available' | 'taken' | 'error';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3.01h3.88c2.27-2.09 3.58-5.17 3.58-8.82Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.96H1.26v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.55.38-2.27v-3.1H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.37l4.02-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.26 6.63l4.02 3.1C6.22 6.88 8.87 4.77 12 4.77Z"
      />
    </svg>
  );
}

/** Debounced availability check for the registration form. */
function useUsernameStatus(username: string): UsernameStatus {
  const [status, setStatus] = useState<UsernameStatus>('idle');

  useEffect(() => {
    const value = username.trim();
    if (!value) {
      setStatus('idle');
      return;
    }
    if (!USERNAME_PATTERN.test(value)) {
      setStatus('invalid');
      return;
    }
    setStatus('checking');
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void supabase
        .rpc('is_username_available', { p_username: value })
        .then(({ data, error }) => {
          if (cancelled) return;
          if (error || data === null) setStatus('error');
          else setStatus(data ? 'available' : 'taken');
        });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  return status;
}

export function WelcomePage() {
  const { t, i18n } = useTranslation();
  const { user, initializing } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isRtl = i18n.dir() === 'rtl';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const [mode, setMode] = useState<Mode>('signin');
  const [banner, setBanner] = useState<string | null>(null);

  // Sign in
  const [identifier, setIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [signInError, setSignInError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Sign up
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    username?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [signUpError, setSignUpError] = useState<string | null>(null);
  const [signingUp, setSigningUp] = useState(false);
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const usernameStatus = useUsernameStatus(mode === 'signup' ? username : '');

  // Google
  const [googleLoading, setGoogleLoading] = useState(false);

  // Forgot password
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  // Surface OAuth / email-link errors passed back in the URL, then clean it up.
  const handledQuery = useRef(false);
  useEffect(() => {
    if (handledQuery.current) return;
    handledQuery.current = true;
    const params = new URLSearchParams(location.search);
    const code = (params.get('error_code') || params.get('error') || '').toLowerCase();
    const description = (params.get('error_description') || '').toLowerCase();
    if (!code && !description) return;

    let key = 'oauthFailed';
    if (code === 'access_denied' || description.includes('cancel')) key = 'oauthCancelled';
    else if (description.includes('provider is not enabled') || description.includes('unsupported provider')) {
      key = 'oauthNotEnabled';
    } else if (code === 'otp_expired' || code === 'email_not_confirmed') {
      key = 'emailCallback';
    }
    setBanner(t(`auth.errors.${key}`));
    navigate('/welcome', { replace: true });
  }, [location.search, navigate, t]);

  if (!initializing && user) return <Navigate to="/" replace />;

  const switchMode = (next: Mode) => {
    setMode(next);
    setBanner(null);
    setSignInError(null);
    setSignUpError(null);
    setFieldErrors({});
    setForgotError(null);
    setForgotSent(false);
    setSentEmail(null);
  };

  // ── Sign in ──────────────────────────────────────────────────────────
  const handleSignIn = async (event: FormEvent) => {
    event.preventDefault();
    if (signingIn) return;
    setSignInError(null);
    if (!identifier.trim()) {
      setSignInError(t('validation.required'));
      return;
    }
    if (!signInPassword) {
      setSignInError(t('validation.required'));
      return;
    }
    setSigningIn(true);
    try {
      await signInWithIdentifier(identifier, signInPassword);
      // AuthProvider picks up the new session and this page redirects to "/".
    } catch (error) {
      setSignInError(mapAuthError(error, t));
    } finally {
      setSigningIn(false);
    }
  };

  // ── Sign up ──────────────────────────────────────────────────────────
  const handleSignUp = async (event: FormEvent) => {
    event.preventDefault();
    if (signingUp) return;
    setSignUpError(null);

    const errors: typeof fieldErrors = {};
    const cleanUsername = username.trim();
    if (!cleanUsername) errors.username = t('validation.required');
    else if (!USERNAME_PATTERN.test(cleanUsername)) errors.username = t('validation.usernameInvalid');
    else if (usernameStatus === 'taken') errors.username = t('validation.usernameTaken');

    const cleanEmail = email.trim();
    if (!cleanEmail) errors.email = t('validation.required');
    else if (!EMAIL_RE.test(cleanEmail)) errors.email = t('validation.emailInvalid');

    if (!password) errors.password = t('validation.required');
    else if (password.length < 8) errors.password = t('validation.passwordMin');

    if (!confirmPassword) errors.confirmPassword = t('validation.required');
    else if (confirmPassword !== password) errors.confirmPassword = t('validation.passwordMismatch');

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSigningUp(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { username: cleanUsername },
          emailRedirectTo: `${window.location.origin}/`,
        },
      });
      if (error) {
        const message = mapAuthError(error, t);
        const raw = (error.message ?? '').toLowerCase();
        if (raw.includes('username_taken') || raw.includes('database error saving new user')) {
          setFieldErrors((prev) => ({ ...prev, username: t('auth.errors.usernameTaken') }));
        } else if (raw.includes('already registered') || raw.includes('already been registered')) {
          setFieldErrors((prev) => ({ ...prev, email: t('auth.errors.emailInUse') }));
        }
        setSignUpError(message);
        return;
      }
      if (data.session) {
        // Email confirmation is disabled — AuthProvider will pick up the session.
        return;
      }
      setSentEmail(cleanEmail);
    } catch (error) {
      setSignUpError(mapAuthError(error, t));
    } finally {
      setSigningUp(false);
    }
  };

  // ── Google OAuth ─────────────────────────────────────────────────────
  const handleGoogle = async () => {
    if (googleLoading) return;
    setBanner(null);
    setGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/` },
      });
      if (error) {
        setBanner(mapAuthError(error, t));
        setGoogleLoading(false);
      }
      // On success the browser navigates away to Google.
    } catch (error) {
      setBanner(mapAuthError(error, t));
      setGoogleLoading(false);
    }
  };

  // ── Forgot password ──────────────────────────────────────────────────
  const handleForgot = async (event: FormEvent) => {
    event.preventDefault();
    if (forgotSending) return;
    setForgotError(null);
    const cleanEmail = forgotEmail.trim();
    if (!EMAIL_RE.test(cleanEmail)) {
      setForgotError(t('auth.errors.invalidEmail'));
      return;
    }
    setForgotSending(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        setForgotError(mapAuthError(error, t));
        return;
      }
      setForgotSent(true);
    } catch (error) {
      setForgotError(mapAuthError(error, t));
    } finally {
      setForgotSending(false);
    }
  };

  const googleButton = (
    <Button
      variant="outline"
      fullWidth
      size="lg"
      loading={googleLoading}
      onClick={() => void handleGoogle()}
      startIcon={googleLoading ? undefined : <GoogleIcon />}
      className="bg-white"
    >
      {googleLoading ? t('auth.googleRedirecting') : t('auth.google')}
    </Button>
  );

  const divider = (
    <div className="my-5 flex items-center gap-3">
      <span className="h-px flex-1 bg-cream-200" aria-hidden />
      <span className="text-xs font-bold text-cocoa-400">{t('auth.or')}</span>
      <span className="h-px flex-1 bg-cream-200" aria-hidden />
    </div>
  );

  const errorBanner = (message: string, className?: string) => (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-2.5 rounded-2xl border border-berry-400/40 bg-berry-100/70 px-3.5 py-3 text-sm font-semibold leading-relaxed text-berry-600',
        className,
      )}
    >
      <AlertCircle className="mt-0.5 size-[18px] shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute -start-28 -top-28 size-96 rounded-full bg-tangerine-200/45 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-36 -end-28 size-[28rem] rounded-full bg-honey-100/80 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute start-1/3 top-1/2 hidden size-64 rounded-full bg-berry-100/50 blur-3xl lg:block" aria-hidden />

      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 pb-2 pt-5 sm:px-6">
        <Logo size="md" />
        <LanguageSwitcher />
      </header>

      <main className="relative mx-auto grid w-full max-w-6xl gap-6 px-4 pb-10 pt-4 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:items-stretch lg:pb-14">
        {/* ── Brand panel (desktop) ── */}
        <section className="relative hidden overflow-hidden rounded-4xl bg-gradient-to-br from-cocoa-900 via-cocoa-800 to-[#5b3a25] p-10 text-cream-50 shadow-lift lg:flex lg:flex-col">
          <div className="bg-dots-light pointer-events-none absolute inset-0 opacity-60" aria-hidden />
          <div className="pointer-events-none absolute -end-20 -top-20 size-72 rounded-full bg-tangerine-500/30 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-24 -start-16 size-72 rounded-full bg-honey-400/20 blur-3xl" aria-hidden />

          <div className="relative flex items-center gap-2">
            <span className="rounded-full border border-cream-50/20 bg-cream-50/10 px-3 py-1 text-xs font-extrabold text-cream-100 backdrop-blur">
              {t('app.name')}
            </span>
          </div>

          <div className="relative mt-10 max-w-md xl:max-w-none xl:pe-28">
            <h1 className="text-[2.6rem] font-bold leading-[1.15] tracking-tight text-cream-50">
              {t('auth.brandHeadline')}
            </h1>
            <p className="mt-4 text-[16px] leading-relaxed text-cream-200/90">{t('auth.brandSub')}</p>
          </div>

          <ul className="relative mt-9 space-y-3.5">
            {[
              { icon: ShoppingBag, text: t('auth.feature1'), tint: 'bg-tangerine-500/25 text-tangerine-200' },
              { icon: Send, text: t('auth.feature2'), tint: 'bg-honey-400/20 text-honey-100' },
              { icon: PartyPopper, text: t('auth.feature3'), tint: 'bg-berry-400/25 text-berry-100' },
            ].map((feature) => (
              <li key={feature.text} className="flex items-center gap-3">
                <span className={cn('grid size-10 shrink-0 place-items-center rounded-2xl', feature.tint)}>
                  <feature.icon className="size-5" aria-hidden />
                </span>
                <span className="text-[15px] font-bold text-cream-100">{feature.text}</span>
              </li>
            ))}
          </ul>

          <div className="relative mt-auto pt-10">
            <div className="flex items-center gap-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <Heart
                  key={i}
                  className={cn(
                    'size-4',
                    i === 2 ? 'fill-tangerine-400 text-tangerine-400' : 'fill-cream-50/20 text-cream-50/25',
                  )}
                  aria-hidden
                />
              ))}
              <span className="ms-2 text-xs font-bold text-cream-200/70">{t('app.tagline')}</span>
            </div>
          </div>

          {/* Floating cravings — kept fully inside the card so they never look clipped */}
          <div className="pointer-events-none absolute end-5 top-24 hidden h-64 w-24 xl:block" aria-hidden>
            <span className="absolute end-0 top-0 grid size-16 animate-float place-items-center rounded-3xl bg-cream-50 text-tangerine-600 shadow-lift [animation-delay:-1s]">
              <Cookie className="size-8" />
            </span>
            <span className="absolute end-12 top-16 grid size-14 animate-float place-items-center rounded-2xl bg-tangerine-500 text-cream-50 shadow-glow [animation-delay:-3s]">
              <CupSoda className="size-7" />
            </span>
            <span className="absolute end-1 top-32 grid size-12 animate-float place-items-center rounded-2xl bg-honey-400 text-cocoa-900 shadow-lift [animation-delay:-4.5s]">
              <CakeSlice className="size-6" />
            </span>
            <span className="absolute end-12 top-48 grid size-11 animate-float place-items-center rounded-2xl bg-berry-400 text-white shadow-lift [animation-delay:-2s]">
              <Lollipop className="size-5" />
            </span>
          </div>
        </section>

        {/* ── Auth card ── */}
        <section className="flex flex-col justify-center rounded-4xl border border-cream-200 bg-cream-50/95 p-6 shadow-lift animate-fade-up sm:p-8 lg:p-9">
          {/* Compact brand header for mobile */}
          <div className="mb-5 lg:hidden">
            <div className="flex items-center gap-2">
              <LogoMark size="sm" />
              <p className="text-lg font-semibold text-cocoa-900">{t('auth.brandHeadline')}</p>
            </div>
            <p className="mt-1.5 text-sm text-cocoa-500">{t('auth.brandSub')}</p>
          </div>

          {banner ? errorBanner(banner, 'mb-4') : null}

          {/* ── Sign in ── */}
          {mode === 'signin' ? (
            <div key="signin" className="animate-fade-up">
              <h2 className="text-[1.75rem] font-semibold leading-tight text-cocoa-900">{t('auth.welcomeBack')}</h2>
              <p className="mt-1.5 text-[15px] text-cocoa-500">{t('auth.signInSub')}</p>

              <form onSubmit={(e) => void handleSignIn(e)} className="mt-6 space-y-4" noValidate>
                <Input
                  label={t('auth.identifier')}
                  placeholder={t('auth.identifierPlaceholder')}
                  autoComplete="username"
                  dir="ltr"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoFocus
                />
                <PasswordInput
                  label={t('auth.password')}
                  labelExtra={
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(EMAIL_RE.test(identifier.trim()) ? identifier.trim() : '');
                        switchMode('forgot');
                      }}
                      className="font-bold text-tangerine-700 underline-offset-2 hover:underline"
                    >
                      {t('auth.forgot')}
                    </button>
                  }
                  placeholder={t('auth.passwordPlaceholder')}
                  autoComplete="current-password"
                  value={signInPassword}
                  onChange={(e) => setSignInPassword(e.target.value)}
                />
                {signInError ? errorBanner(signInError) : null}
                <Button type="submit" size="lg" fullWidth loading={signingIn}>
                  {signingIn ? t('auth.submittingSignIn') : t('auth.submitSignIn')}
                </Button>
              </form>

              {divider}
              {googleButton}

              <p className="mt-6 text-center text-sm text-cocoa-500">
                {t('auth.noAccount')}{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-extrabold text-tangerine-700 underline-offset-2 hover:underline"
                >
                  {t('auth.goSignUp')}
                </button>
              </p>
            </div>
          ) : null}

          {/* ── Sign up ── */}
          {mode === 'signup' && !sentEmail ? (
            <div key="signup" className="animate-fade-up">
              <h2 className="text-[1.75rem] font-semibold leading-tight text-cocoa-900">{t('auth.createTitle')}</h2>
              <p className="mt-1.5 text-[15px] text-cocoa-500">{t('auth.createSub')}</p>

              <form onSubmit={(e) => void handleSignUp(e)} className="mt-6 space-y-4" noValidate>
                <Input
                  label={t('auth.username')}
                  placeholder={t('auth.usernamePlaceholder')}
                  autoComplete="username"
                  dir="ltr"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.replace(/\s/g, ''));
                    if (fieldErrors.username) setFieldErrors((prev) => ({ ...prev, username: undefined }));
                  }}
                  error={fieldErrors.username}
                  labelExtra={
                    username.trim() ? (
                      <UsernameStatusBadge status={usernameStatus} />
                    ) : undefined
                  }
                  hint={t('auth.usernameHint')}
                />
                <Input
                  label={t('auth.email')}
                  type="email"
                  placeholder={t('auth.emailPlaceholder')}
                  autoComplete="email"
                  dir="ltr"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  error={fieldErrors.email}
                />
                <div className="grid gap-4 sm:grid-cols-2">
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
                </div>
                {signUpError ? errorBanner(signUpError) : null}
                <Button type="submit" size="lg" fullWidth loading={signingUp}>
                  {signingUp ? t('auth.submittingSignUp') : t('auth.submitSignUp')}
                </Button>
                <p className="text-center text-xs leading-relaxed text-cocoa-400">{t('auth.terms')}</p>
              </form>

              {divider}
              {googleButton}

              <p className="mt-6 text-center text-sm text-cocoa-500">
                {t('auth.haveAccount')}{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="font-extrabold text-tangerine-700 underline-offset-2 hover:underline"
                >
                  {t('auth.goSignIn')}
                </button>
              </p>
            </div>
          ) : null}

          {/* ── Check email ── */}
          {mode === 'signup' && sentEmail ? (
            <div key="sent" className="animate-fade-up text-center">
              <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-sage-100 text-sage-700">
                <MailCheck className="size-8" aria-hidden />
              </span>
              <h2 className="mt-5 text-[1.75rem] font-semibold leading-tight text-cocoa-900">
                {t('auth.checkEmailTitle')}
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-cocoa-500">
                {t('auth.checkEmailBody', { email: sentEmail })}
              </p>
              <Button
                size="lg"
                className="mt-6"
                onClick={() => switchMode('signin')}
                endIcon={<ArrowIcon />}
              >
                {t('auth.checkEmailBack')}
              </Button>
            </div>
          ) : null}

          {/* ── Forgot password ── */}
          {mode === 'forgot' ? (
            <div key="forgot" className="animate-fade-up">
              <span className="grid size-12 place-items-center rounded-2xl bg-tangerine-100 text-tangerine-700">
                <Sparkles className="size-6" aria-hidden />
              </span>
              <h2 className="mt-4 text-[1.75rem] font-semibold leading-tight text-cocoa-900">
                {t('auth.forgotTitle')}
              </h2>
              <p className="mt-1.5 text-[15px] leading-relaxed text-cocoa-500">{t('auth.forgotSub')}</p>

              {forgotSent ? (
                <div
                  role="status"
                  className="mt-6 flex items-start gap-3 rounded-2xl border border-sage-400/50 bg-sage-100/80 p-4 text-sm font-semibold leading-relaxed text-sage-700"
                >
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0" aria-hidden />
                  <span>{t('auth.forgotSent')}</span>
                </div>
              ) : (
                <form onSubmit={(e) => void handleForgot(e)} className="mt-6 space-y-4" noValidate>
                  <Input
                    label={t('auth.email')}
                    type="email"
                    placeholder={t('auth.emailPlaceholder')}
                    autoComplete="email"
                    dir="ltr"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    error={forgotError}
                    autoFocus
                  />
                  <Button type="submit" size="lg" fullWidth loading={forgotSending}>
                    {forgotSending ? t('auth.forgotSending') : t('auth.forgotSubmit')}
                  </Button>
                </form>
              )}

              <p className="mt-6 text-center text-sm">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="inline-flex items-center gap-1.5 font-extrabold text-tangerine-700 underline-offset-2 hover:underline"
                >
                  <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
                  {t('auth.forgotBack')}
                </button>
              </p>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

function UsernameStatusBadge({ status }: { status: UsernameStatus }) {
  const { t } = useTranslation();
  if (status === 'checking') {
    return <span className="font-bold text-cocoa-400">{t('validation.usernameChecking')}</span>;
  }
  if (status === 'available') {
    return (
      <span className="inline-flex items-center gap-1 font-bold text-sage-700">
        <CheckCircle2 className="size-3.5" aria-hidden />
        {t('validation.usernameAvailable')}
      </span>
    );
  }
  if (status === 'taken') {
    return <span className="font-bold text-berry-600">{t('validation.usernameTaken')}</span>;
  }
  if (status === 'invalid') {
    return <span className="font-bold text-berry-600">{t('auth.usernameHint')}</span>;
  }
  return null;
}
