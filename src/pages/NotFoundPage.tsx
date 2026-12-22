import { Compass, Home } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { Logo } from '@/components/layout/Logo';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/contexts/AuthContext';

export function NotFoundPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();

  return (
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div className="bg-dots-soft pointer-events-none absolute inset-0 opacity-50" aria-hidden />
      <div className="pointer-events-none absolute -end-20 -top-24 size-72 rounded-full bg-tangerine-200/40 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-24 -start-16 size-72 rounded-full bg-honey-200/40 blur-3xl" aria-hidden />

      <div className="absolute end-4 top-4 z-10">
        <LanguageSwitcher size="sm" />
      </div>

      <div className="relative w-full max-w-lg rounded-4xl border border-cream-200 bg-cream-50/95 p-7 text-center shadow-soft animate-fade-up sm:p-10">
        <Logo size="md" className="justify-center" />

        <div className="mt-7 flex items-center justify-center gap-3">
          <span className="font-display text-6xl font-bold leading-none text-tangerine-500 sm:text-7xl" aria-hidden>
            4
          </span>
          <span className="grid size-16 place-items-center rounded-3xl bg-tangerine-100 text-tangerine-700 sm:size-20">
            <Compass className="size-8 sm:size-10" aria-hidden />
          </span>
          <span className="font-display text-6xl font-bold leading-none text-tangerine-500 sm:text-7xl" aria-hidden>
            4
          </span>
        </div>

        <h1 className="mt-6 text-2xl font-semibold text-cocoa-900 sm:text-3xl">{t('notFound.title')}</h1>
        <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-cocoa-500">{t('notFound.body')}</p>

        <div className="mt-7 flex items-center justify-center">
          <Button startIcon={<Home />} onClick={() => navigate(user ? '/' : '/welcome')}>
            {user ? t('notFound.goHome') : t('auth.submitSignIn')}
          </Button>
        </div>
      </div>
    </div>
  );
}
