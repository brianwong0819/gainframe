'use client'

import { reportDate, toLocalDate, type WeeklySummaryRow } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { readAuthConfig } from '@/auth/config'
import { loadSession } from '@/db/auth-session'
import { db } from '@/db/client'
import { currentProfile } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { formatDay, formatMonth } from '@/features/history/dates'
import { deviceTimeZone } from '@/i18n/time-zone'
import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { PressableLink } from '@/ui/pressable'

import { useReportSpan, WeeklyReportBody } from './weekly-report'

const config = readAuthConfig()

const loadReports = (): Promise<WeeklySummaryRow[]> =>
  db.weeklySummaries
    .orderBy('weekStart')
    .reverse()
    .filter((row) => row.deletedAt === null)
    .toArray()
const loadSignedIn = async () => (await loadSession(db)) !== null
const loadProfile = async () => (await currentProfile(db)) ?? null

/** The row on Progress that opens the weekly reports. */
export function ReportsRow() {
  const t = useTranslations('reports')
  return (
    <PressableLink href="/progress/reports" className={cardRowClass}>
      <CardRowContent title={t('title')}>
        <span className="text-label text-ink-2">{t('rowHint')}</span>
      </CardRowContent>
    </PressableLink>
  )
}

/**
 * Every weekly report stored on the device (M5-08), newest first, under a
 * heading per month. Before the first one, the page says what it needs: an
 * account and daily targets, which the server's job reads, and a week with
 * something logged.
 */
export function PastReports() {
  const locale = useLocale()
  const span = useReportSpan()
  const reports = useLiveQuery(loadReports)
  if (reports === undefined) return null
  if (reports.length === 0) return <NoReports />
  const months = Map.groupBy(reports, ({ weekStart }) => formatMonth(weekStart, locale))
  return [...months].map(([month, rows]) => (
    <section key={month} aria-label={month} className="flex flex-col gap-8">
      <h2 className="text-label font-semibold text-ink-3">{month}</h2>
      <ul className="flex flex-col gap-8">
        {rows.map((row) => (
          <li key={row.id} className="flex flex-col gap-12 rounded-group bg-surface p-16">
            <h3 className="text-body font-semibold">{span(row.snapshot)}</h3>
            <WeeklyReportBody row={row} />
          </li>
        ))}
      </ul>
    </section>
  ))
}

function NoReports() {
  const t = useTranslations('reports')
  const locale = useLocale()
  const signedIn = useLiveQuery(loadSignedIn)
  const profile = useLiveQuery(loadProfile)
  if (signedIn === undefined || profile === undefined) return null

  let text: string
  let link: { href: string; label: string } | null = null
  if (!signedIn) {
    text = t('signedOut')
    if (config !== null) link = { href: '/settings/sign-in', label: t('signIn') }
  } else if (profile === null) {
    text = t('noTargets')
    link = { href: '/food', label: t('setTargets') }
  } else {
    const timeZone = deviceTimeZone()
    const today = toLocalDate(new Date().toISOString(), timeZone)
    text = t('first', { date: formatDay(reportDate(today, timeZone), locale) })
  }
  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <p className="text-body text-ink-2">{text}</p>
      {link !== null && (
        <PressableLink
          href={link.href}
          className="rounded-full bg-sunk px-16 py-12 text-center text-body font-semibold text-ink"
        >
          {link.label}
        </PressableLink>
      )}
    </section>
  )
}
