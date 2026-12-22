import { Database, KeyRound, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher';
import { Logo } from '@/components/layout/Logo';

/**
 * Shown when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are missing.
 * We never fake a backend: instead we explain exactly how to connect a real project.
 */
export function SetupRequired() {
  const { t } = useTranslation();

  const steps = [
    { icon: Sparkles, title: t('setup.step1Title'), body: t('setup.step1Body') },
    { icon: Database, title: t('setup.step2Title'), body: t('setup.step2Body') },
    { icon: KeyRound, title: t('setup.step3Title'), body: t('setup.step3Body') },
    { icon: RotateCcw, title: t('setup.step4Title'), body: t('setup.step4Body') },
  ];

  return (
    <div className="relative min-h-dvh overflow-hidden px-4 py-8 sm:px-6 sm:py-12">
      <div className="pointer-events-none absolute -start-24 -top-24 size-80 rounded-full bg-tangerine-200/40 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 -end-24 size-96 rounded-full bg-honey-100/70 blur-3xl" aria-hidden />

      <div className="relative mx-auto w-full max-w-3xl">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Logo size="md" />
          <LanguageSwitcher />
        </div>

        <div className="rounded-4xl border border-cream-200 bg-cream-50/95 p-6 shadow-lift sm:p-9">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-tangerine-100 px-3 py-1 text-xs font-extrabold text-tangerine-800">
            <ShieldCheck className="size-3.5" aria-hidden />
            {t('setup.badge')}
          </span>
          <h1 className="mt-3 text-2xl font-semibold leading-snug text-cocoa-900 sm:text-3xl">
            {t('setup.title')}
          </h1>
          <p className="mt-2.5 max-w-2xl text-[15px] leading-relaxed text-cocoa-500">{t('setup.body')}</p>

          <ol className="mt-7 space-y-4">
            {steps.map((step, index) => (
              <li
                key={step.title}
                className="flex items-start gap-4 rounded-3xl border border-cream-200 bg-white/70 p-4 sm:p-5"
              >
                <span className="relative grid size-11 shrink-0 place-items-center rounded-2xl bg-tangerine-100 text-tangerine-700">
                  <step.icon className="size-5" aria-hidden />
                  <span className="absolute -end-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-cocoa-900 text-[11px] font-extrabold text-cream-50">
                    {index + 1}
                  </span>
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-cocoa-900">{step.title}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-cocoa-500">{step.body}</p>
                  {index === 2 ? (
                    <pre
                      dir="ltr"
                      className="mt-3 overflow-x-auto rounded-2xl bg-cocoa-900 p-3.5 text-start text-xs leading-relaxed text-cream-100"
                    >
                      <code>{'VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co\nVITE_SUPABASE_ANON_KEY=YOUR-PUBLIC-ANON-OR-PUBLISHABLE-KEY'}</code>
                    </pre>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-6 rounded-2xl border border-honey-400/40 bg-honey-100/70 p-4 text-sm font-semibold leading-relaxed text-cocoa-800">
            {t('setup.keysNote')}
          </div>
          <p className="mt-4 text-sm text-cocoa-500">{t('setup.readme')}</p>
        </div>
      </div>
    </div>
  );
}
