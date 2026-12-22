'use client'

import { useTranslations } from 'next-intl'

import { AccountRow } from '@/features/account/account-row'
import { LanguageSwitch } from '@/features/settings/language-switch'
import { NotificationsCard } from '@/features/settings/notifications-card'
import { BackLink } from '@/ui/back-link'
import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'

// The food table's sources, named as each asks to be cited (docs/design/credits.md).
const SOURCES = [
  { key: 'sourceMyfcd', href: 'https://myfcd.moh.gov.my/' },
  { key: 'sourceUsda', href: 'https://fdc.nal.usda.gov/' },
  // SG FoodID's terms ask for this notice and a link to the terms, and no
  // suggestion that the Health Promotion Board endorses the app.
  { key: 'sourceSgfoodid', href: 'https://go.gov.sg/termsofuse-hpbsgfoodid' },
  { key: 'sourceOpenpowerlifting', href: 'https://www.openpowerlifting.org' },
] as const

// The pages below Settings, as rows of one card.
const LINKS = [
  { key: 'weightSteps', href: '/settings/weight-steps' },
  { key: 'diagnostics', href: '/settings/diagnostics' },
  { key: 'about', href: '/about' },
] as const

export default function SettingsPage() {
  const t = useTranslations('settings')
  const tToday = useTranslations('today')
  const tLanguage = useTranslations('language')
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/" label={tToday('title')} />
        <h1 className="text-title">{t('title')}</h1>
      </header>
      <AccountRow />
      <NotificationsCard />
      <section className="flex flex-col gap-8">
        <h2 className="text-label text-ink-3">{tLanguage('label')}</h2>
        <LanguageSwitch />
      </section>
      <nav className="flex flex-col rounded-group bg-surface px-16">
        {LINKS.map(({ key, href }) => (
          <PressableLink
            key={key}
            href={href}
            className="flex items-center justify-between gap-12 border-b border-line py-12"
          >
            <span className="flex flex-col">
              <span className="text-body text-ink">{t(key)}</span>
              <span className="text-label text-ink-3">{t(`${key}Hint`)}</span>
            </span>
            <span className="text-ink-3">
              <Chevron direction="right" />
            </span>
          </PressableLink>
        ))}
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-12 py-16 text-body text-ink [&::-webkit-details-marker]:hidden">
            {t('dataSources')}
            <span className="text-ink-3 group-open:rotate-90">
              <Chevron direction="right" />
            </span>
          </summary>
          <ul className="flex flex-col gap-8 pb-16 text-label text-ink-2">
            {SOURCES.map(({ key, href }) => (
              <li key={key}>
                <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
                  {t(key)}
                </a>
              </li>
            ))}
          </ul>
        </details>
      </nav>
    </main>
  )
}
