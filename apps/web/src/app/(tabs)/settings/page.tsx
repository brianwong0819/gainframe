'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { AccountRow } from '@/features/account/account-row'
import { TargetsSheet } from '@/features/food/targets-sheet'
import { InstallRow } from '@/features/install/install-entry'
import { LanguageSwitch } from '@/features/settings/language-switch'
import { NotificationsCard } from '@/features/settings/notifications-card'
import { PageHeader } from '@/ui/page-header'
import { Chevron } from '@/ui/chevron'
import { Pressable, PressableLink } from '@/ui/pressable'
import { Group } from '@/ui/group'
import { Unfold } from '@/ui/unfold'

// The food table's sources, named as each asks to be cited (docs/design/credits.md).
const SOURCES = [
  { key: 'sourceMyfcd', href: 'https://myfcd.moh.gov.my/' },
  { key: 'sourceUsda', href: 'https://fdc.nal.usda.gov/' },
  // SG FoodID's terms ask for this notice and a link to the terms, and no
  // suggestion that the Health Promotion Board endorses the app.
  { key: 'sourceSgfoodid', href: 'https://go.gov.sg/termsofuse-hpbsgfoodid' },
  { key: 'sourceOpenpowerlifting', href: 'https://www.openpowerlifting.org' },
] as const

const ROW = 'flex items-center justify-between gap-12 py-12 text-left'

type RowKey = 'profile' | 'weightSteps' | 'dataBackup' | 'about' | 'diagnostics'

function RowText({ row }: { row: RowKey }) {
  const t = useTranslations('settings')
  return (
    <>
      <span className="flex min-w-0 flex-col">
        <span className="text-body text-ink">{t(row)}</span>
        <span className="text-label text-ink-3">{t(`${row}Hint`)}</span>
      </span>
      <span className="text-ink-3">
        <Chevron direction="right" />
      </span>
    </>
  )
}

function LinkRow({ row, href }: { row: RowKey; href: string }) {
  return (
    <PressableLink href={href} className={`${ROW} border-b border-line last:border-b-0`}>
      <RowText row={row} />
    </PressableLink>
  )
}

export default function SettingsPage() {
  const t = useTranslations('settings')
  const tToday = useTranslations('today')
  const tLanguage = useTranslations('language')
  const [editingTargets, setEditingTargets] = useState(false)
  const [sourcesOpen, setSourcesOpen] = useState(false)
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/', label: tToday('title') }} title={t('title')} />
      <AccountRow />
      <NotificationsCard />
      <Group heading={tLanguage('label')}>
        <LanguageSwitch />
      </Group>
      <nav className="flex flex-col rounded-group bg-surface px-16">
        <Pressable
          onClick={() => {
            setEditingTargets(true)
          }}
          className={`${ROW} border-b border-line`}
        >
          <RowText row="profile" />
        </Pressable>
        <LinkRow row="weightSteps" href="/settings/weight-steps" />
        <LinkRow row="dataBackup" href="/settings/data" />
        <LinkRow row="about" href="/about" />
        <div className="browser-only border-b border-line">
          <InstallRow quiet />
        </div>
        <div className="border-b border-line">
          <Pressable
            aria-expanded={sourcesOpen}
            onClick={() => {
              setSourcesOpen(!sourcesOpen)
            }}
            className="flex w-full items-center justify-between gap-12 py-16 text-left text-body text-ink"
          >
            {t('dataSources')}
            <span className="text-ink-3">
              <Chevron direction="right" open={sourcesOpen} />
            </span>
          </Pressable>
          <Unfold open={sourcesOpen}>
            <ul className="flex flex-col gap-8 pb-16 text-label text-ink-2">
              {SOURCES.map(({ key, href }) => (
                <li key={key}>
                  <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
                    {t(key)}
                  </a>
                </li>
              ))}
            </ul>
          </Unfold>
        </div>
        <LinkRow row="diagnostics" href="/settings/diagnostics" />
      </nav>
      <TargetsSheet
        open={editingTargets}
        onClose={() => {
          setEditingTargets(false)
        }}
      />
    </main>
  )
}
