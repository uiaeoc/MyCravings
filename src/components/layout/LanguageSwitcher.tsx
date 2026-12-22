import { useTranslation } from 'react-i18next';
import { changeLanguage, type Language } from '@/i18n';
import { cn } from '@/lib/utils';

const OPTIONS: Array<{ value: Language; label: string; titleKey: string }> = [
  { value: 'en', label: 'EN', titleKey: 'lang.english' },
  { value: 'ar', label: 'عربي', titleKey: 'lang.arabic' },
];

export function LanguageSwitcher({
  className,
  size = 'md',
}: {
  className?: string;
  size?: 'sm' | 'md';
}) {
  const { i18n, t } = useTranslation();
  const current: Language = i18n.language.startsWith('ar') ? 'ar' : 'en';

  return (
    <div
      role="group"
      aria-label={t('lang.switchTo')}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border border-cream-300 bg-white/75 p-1 shadow-[inset_0_1px_2px_rgba(64,47,37,0.04)]',
        className,
      )}
    >
      {OPTIONS.map((option) => {
        const active = current === option.value;
        return (
          <button
            key={option.value}
            type="button"
            lang={option.value}
            title={t(option.titleKey)}
            aria-pressed={active}
            onClick={() => {
              if (!active) void changeLanguage(option.value);
            }}
            className={cn(
              'inline-flex items-center justify-center rounded-full font-bold transition-all duration-200',
              size === 'sm' ? 'h-7 min-w-11 px-2.5 text-xs' : 'h-8 min-w-12 px-3 text-[13px]',
              option.value === 'ar' && '[font-family:Tajawal,ui-sans-serif,sans-serif]',
              active
                ? 'bg-tangerine-600 text-white shadow-soft'
                : 'text-cocoa-500 hover:bg-cream-100 hover:text-cocoa-900',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
