'use client'

import { motion, useInView } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useRef } from 'react'

import { AboutClip, AboutFilm, AboutShot } from '@/features/about/about-media'
import { DemoTry } from '@/features/demo/demo'
import { Mark } from '@/pwa/mark-svg'
import { BackLink } from '@/ui/back-link'
import { std } from '@/ui/motion'
import { RollingNumber } from '@/ui/rolling-number'

// The intro page for someone new to the project (M7-02, M7-07): what the app
// is, one tap into the sample (M7-01), three figures from the sample, then
// one story per thing it does well, each with the card it is about, and the
// sample button again at the end. It lives outside the tabs, because `/` is
// Today and the installed app opens there (L-017).

const REPOSITORY = 'https://github.com/brianwong0819/gainframe'

// The sample user's figures on "Since day one" (M7-09), the same on any day
// the sample is loaded; e2e/about.spec.ts checks them against that page.
const STATS = [
  { value: '56', zero: '00', unit: 'dayUnit', label: 'statDays', gain: false },
  { value: '+2.0', zero: '+0.0', unit: 'kg', label: 'statWeight', gain: true },
  { value: '+25%', zero: '+00%', unit: null, label: 'statSquat', gain: true },
] as const

const STORIES = [
  { key: 'Protein', kind: 'clip', name: 'protein', label: 'clipProtein' },
  { key: 'Workout', kind: 'shot', name: 'workout-card', label: 'shotWorkout' },
  { key: 'Muscles', kind: 'clip', name: 'muscles', label: 'clipMuscles' },
  { key: 'Plateau', kind: 'shot', name: 'plateau', label: 'shotPlateau' },
  { key: 'Coach', kind: 'shot', name: 'coach', label: 'shotCoach' },
  { key: 'Journey', kind: 'clip', name: 'journey', label: 'clipJourney' },
] as const

/** Rises into place once, the first time a third of it is on screen. */
function Reveal({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={std}
    >
      {children}
    </motion.div>
  )
}

/** The sample's three figures, which roll up from zero once they come into view. */
function Stats() {
  const t = useTranslations('about')
  const strip = useRef<HTMLDListElement>(null)
  const seen = useInView(strip, { once: true, amount: 0.6 })
  return (
    <section aria-label={t('statsLabel')} className="flex flex-col gap-12">
      <dl ref={strip} className="about-stats">
        {STATS.map(({ value, zero, unit, label, gain }) => (
          <div key={label} className="flex flex-col gap-4">
            <dt className="order-last text-label text-ink-2">{t(label)}</dt>
            <dd className={`flex items-baseline gap-4 ${gain ? 'text-accent' : 'text-ink'}`}>
              <span className="num text-title" aria-label={value}>
                <RollingNumber value={seen ? value : zero} />
              </span>
              {unit !== null && (
                <span className="text-label text-ink-2">{unit === 'kg' ? unit : t(unit)}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-label text-ink-3">{t('statsNote')}</p>
    </section>
  )
}

export default function AboutPage() {
  const t = useTranslations('about')
  const tDemo = useTranslations('demo')
  const locale = useLocale()
  return (
    <main className="about flex flex-col gap-40 pb-20">
      <header className="about-hero">
        <div className="flex flex-col gap-20">
          <BackLink href="/" label={tDemo('openApp')} />
          <div className="flex items-center gap-12">
            <Mark className="about-mark" />
            <p className="text-body font-semibold text-ink">{t('title')}</p>
          </div>
          <h1 className="text-title whitespace-pre-line">{t('headline')}</h1>
          <p className="text-body text-ink-2">{t('pitch')}</p>
          <DemoTry />
        </div>
        <div className="about-phone">
          <AboutClip name="workout" locale={locale} label={t('clipWorkout')} />
        </div>
      </header>

      <section aria-labelledby="about-film" className="flex flex-col gap-12">
        <h2 id="about-film" className="text-section">
          {t('filmTitle')}
        </h2>
        <AboutFilm label={t('filmLabel')} playLabel={t('filmPlay')} />
        <p className="text-label text-ink-2">{t('filmNote')}</p>
      </section>

      <Stats />

      {STORIES.map(({ key, kind, name, label }, index) => (
        <Reveal key={key} className="about-story">
          <section aria-labelledby={`about-${key}`} className="flex flex-col gap-12">
            <p className="flex items-baseline gap-8 text-label text-ink-3">
              <span className="num">{String(index + 1).padStart(2, '0')}</span>
              <span>{t(`story${key}Kicker`)}</span>
            </p>
            <h2 id={`about-${key}`} className="text-section text-balance">
              {t(`story${key}Title`)}
            </h2>
            <p className="text-body text-ink-2">{t(`story${key}Text`)}</p>
          </section>
          <div className="about-card">
            {kind === 'clip' ? (
              <AboutClip name={name} locale={locale} label={t(label)} />
            ) : (
              <AboutShot name={name} locale={locale} label={t(label)} />
            )}
          </div>
        </Reveal>
      ))}

      <Reveal className="about-end">
        <h2 className="text-title whitespace-pre-line">{t('endTitle')}</h2>
        <DemoTry />
        <p className="text-label text-ink-2">{t('endTags')}</p>
        <a
          href={REPOSITORY}
          target="_blank"
          rel="noopener noreferrer"
          className="tap-area self-start py-12 text-label text-ink-2 underline"
        >
          {t('source')}
        </a>
      </Reveal>
    </main>
  )
}
