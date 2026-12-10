'use client'

import { useLocale, useTranslations } from 'next-intl'

import { DemoTry } from '@/features/demo/demo'
import { Mark } from '@/pwa/mark-svg'
import { BackLink } from '@/ui/back-link'
import { WideColumns } from '@/ui/wide-columns'

// The intro page for someone new to the project (M7-02): what the app is, a
// look at it, and one tap into the sample (M7-01). It lives outside the tabs,
// because `/` is Today and the installed app opens there (L-017).

const REPOSITORY = 'https://github.com/brianwong0819/gainframe'

// Screenshots of the sample data at 390×844 in each language and colour
// scheme, taken by scripts/about-shots.ts.
const SHOTS = [
  { name: 'today', alt: 'shotToday' },
  { name: 'progress', alt: 'shotProgress' },
  { name: 'plateau', alt: 'shotPlateau' },
  { name: 'food', alt: 'shotFood' },
] as const

const FEATURES = [
  { title: 'trainEatTitle', text: 'trainEatText' },
  { title: 'surplusTitle', text: 'surplusText' },
  { title: 'plateauTitle', text: 'plateauText' },
  { title: 'coachTitle', text: 'coachText' },
] as const

const BUILT = ['builtApp', 'builtCloud', 'builtAi'] as const

export default function AboutPage() {
  const t = useTranslations('about')
  const tDemo = useTranslations('demo')
  const locale = useLocale()
  return (
    <main className="flex flex-col gap-28 pb-20">
      <WideColumns
        start={
          <>
            <header className="flex flex-col gap-16">
              <BackLink href="/" label={tDemo('openApp')} />
              <Mark className="about-mark" />
              <h1 className="text-title">{t('title')}</h1>
              <p className="text-body text-ink-2">{t('pitch')}</p>
            </header>
            <DemoTry />
            <section aria-labelledby="about-shots" className="flex flex-col gap-8">
              <h2 id="about-shots" className="text-label text-ink-3">
                {t('shotsHeading')}
              </h2>
              <ul className="about-shots">
                {SHOTS.map(({ name, alt }) => (
                  <li key={name}>
                    <picture>
                      <source
                        media="(prefers-color-scheme: dark)"
                        srcSet={`/about/${name}-${locale}-dark.jpg`}
                      />
                      {/* A static export has no image optimizer; the files are sized for a 2x screen. */}
                      <img
                        src={`/about/${name}-${locale}-light.jpg`}
                        alt={t(alt)}
                        width={390}
                        height={844}
                        loading="lazy"
                        className="about-shot"
                      />
                    </picture>
                  </li>
                ))}
              </ul>
            </section>
          </>
        }
        end={
          <>
            <section aria-labelledby="about-features" className="flex flex-col gap-8">
              <h2 id="about-features" className="text-label text-ink-3">
                {t('featuresHeading')}
              </h2>
              <ul className="flex flex-col gap-12">
                {FEATURES.map(({ title, text }) => (
                  <li key={title} className="flex flex-col gap-4 rounded-group bg-surface p-16">
                    <h3 className="text-body font-semibold text-ink">{t(title)}</h3>
                    <p className="text-label text-ink-2">{t(text)}</p>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="about-built" className="flex flex-col gap-8">
              <h2 id="about-built" className="text-label text-ink-3">
                {t('builtHeading')}
              </h2>
              <ul className="flex flex-col gap-12 rounded-group bg-surface p-16">
                {BUILT.map((key) => (
                  <li key={key} className="text-label text-ink-2">
                    {t(key)}
                  </li>
                ))}
              </ul>
            </section>
            <a
              href={REPOSITORY}
              target="_blank"
              rel="noopener noreferrer"
              className="self-start py-8 text-label text-ink-2 underline"
            >
              {t('source')}
            </a>
          </>
        }
      />
    </main>
  )
}
