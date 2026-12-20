'use client'

import { motion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { AboutClip, AboutShot } from '@/features/about/about-media'
import { DemoTry } from '@/features/demo/demo'
import { Mark } from '@/pwa/mark-svg'
import { BackLink } from '@/ui/back-link'
import { std } from '@/ui/motion'

// The intro page for someone new to the project (M7-02, M7-07): what the app
// is, one tap into the sample (M7-01), then one story per thing it does well,
// each with a clip or a screenshot of the sample. It lives outside the tabs,
// because `/` is Today and the installed app opens there (L-017).

const REPOSITORY = 'https://github.com/brianwong0819/gainframe'

interface Media {
  kind: 'clip' | 'shot'
  name: string
  label: string
}

const STORIES = [
  { key: 'Protein', media: { kind: 'clip', name: 'protein', label: 'clipProtein' } },
  { key: 'Workout', media: { kind: 'clip', name: 'workout', label: 'clipWorkout' } },
  { key: 'Plateau', media: { kind: 'shot', name: 'plateau', label: 'shotPlateau' } },
  { key: 'Journey', media: { kind: 'clip', name: 'journey', label: 'clipJourney' } },
  { key: 'Ai', media: { kind: 'shot', name: 'today', label: 'shotToday' } },
] as const satisfies readonly { key: string; media: Media }[]

const MORE = [
  { name: 'progress', label: 'shotProgress' },
  { name: 'food', label: 'shotFood' },
] as const

const BUILT = ['builtApp', 'builtCloud', 'builtAi'] as const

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
        <div className="about-frame">
          <AboutClip name="workout" locale={locale} label={t('clipWorkout')} />
        </div>
      </header>

      {STORIES.map(({ key, media }, index) => (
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
          <div className="about-frame">
            {media.kind === 'clip' ? (
              <AboutClip name={media.name} locale={locale} label={t(media.label)} />
            ) : (
              <AboutShot name={media.name} locale={locale} label={t(media.label)} />
            )}
          </div>
        </Reveal>
      ))}

      <Reveal className="flex flex-col gap-12">
        <h2 className="text-label text-ink-3">{t('moreHeading')}</h2>
        <ul className="about-shots">
          {MORE.map(({ name, label }) => (
            <li key={name}>
              <AboutShot name={name} locale={locale} label={t(label)} />
            </li>
          ))}
        </ul>
      </Reveal>

      <Reveal className="flex flex-col gap-12">
        <h2 className="text-label text-ink-3">{t('builtHeading')}</h2>
        <ul className="flex flex-col gap-12 rounded-group bg-surface p-16">
          {BUILT.map((key) => (
            <li key={key} className="text-label text-ink-2">
              {t(key)}
            </li>
          ))}
        </ul>
        <a
          href={REPOSITORY}
          target="_blank"
          rel="noopener noreferrer"
          className="self-start py-12 text-label text-ink-2 underline"
        >
          {t('source')}
        </a>
      </Reveal>
    </main>
  )
}
