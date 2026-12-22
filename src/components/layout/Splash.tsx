import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { LogoMark } from '@/components/layout/Logo';

export function Splash() {
  const { t } = useTranslation();

  return (
    <div
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6"
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute -start-24 -top-24 size-72 rounded-full bg-tangerine-200/40 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-28 -end-20 size-80 rounded-full bg-honey-100/70 blur-3xl" aria-hidden />

      <motion.div
        initial={{ scale: 0.7, opacity: 0, rotate: -8 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        className="relative"
      >
        <span className="absolute -inset-4 rounded-[2rem] bg-tangerine-200/50 blur-xl" aria-hidden />
        <LogoMark size="lg" className="relative animate-float" />
        <span className="absolute -end-2 -top-2 size-3 rounded-full bg-honey-400" aria-hidden />
        <span className="absolute -bottom-1 -start-3 size-2 rounded-full bg-berry-400" aria-hidden />
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.35 }}
        className="mt-6 text-3xl font-bold tracking-tight text-cocoa-900"
      >
        My Cravings
      </motion.h1>
      <motion.p
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.35 }}
        className="mt-2 text-center text-[15px] font-semibold text-cocoa-500"
      >
        {t('splash.tagline')}
      </motion.p>

      <div className="mt-8 flex items-center gap-1.5" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-2.5 animate-bob rounded-full bg-tangerine-500"
            style={{ animationDelay: `${i * 0.16}s` }}
          />
        ))}
      </div>
    </div>
  );
}
