'use client'

import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { formatShortDay } from '@/features/history/dates'
import { KnownRow } from '@/features/known/known-row'
import { deviceTimeZone } from '@/i18n/time-zone'
import { PressableLink } from '@/ui/pressable'
import { RollingNumber } from '@/ui/rolling-number'

import { ConsistencyGrid } from './consistency-grid'
import { FunFactCard } from './fun-fact-card'
import { CompareTable, LiftList } from './journey-sections'
import { JourneyWeight } from './journey-weight'
import { MilestoneList } from './milestone-list'
import { useArrived } from './use-arrived'
import { useJourney } from './use-journey'

/**
 * "Since day one" (M7-09, "Since day one" in docs/design/journey.md): the day
 * count from the first finished workout, weight since then as the hero, the
 * first week against the last seven days, each main lift's first and best,
 * the consistency grid, the milestones and a row to "What it knows about you". Before the first workout it says
 * what will appear and links to the Workout tab.
 */
export function JourneyScreen() {
  const t = useTranslations('journey')
  const locale = useLocale()
  const arrived = useArrived()
  const [today] = useState<LocalDate>(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const view = useJourney(today)
  if (view === undefined) return null

  if (view === null) {
    return (
      <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
        <p className="text-body text-ink-2">{t('empty')}</p>
        <PressableLink
          href="/workout"
          className="rounded-full bg-accent px-16 py-12 text-center text-body font-semibold text-accent-ink"
        >
          {t('start')}
        </PressableLink>
      </section>
    )
  }

  const { journey, milestones } = view
  const weightMarks = milestones.reached
    .filter(({ kind }) => kind === 'weightGain')
    .map(({ localDate }) => localDate)

  return (
    <>
      <div className="flex flex-col gap-4">
        <p className="text-label text-ink-2">
          {t('since', { date: formatShortDay(journey.dayOne, locale) })}
        </p>
        <p className="flex items-baseline gap-8">
          <span className="sr-only">{t('day', { day: journey.day })}</span>
          <span aria-hidden className="text-title">
            {t('dayBefore')}
          </span>
          <span aria-hidden className="num text-display">
            <RollingNumber value={String(arrived ? journey.day : 0)} />
          </span>
          {t('dayAfter') !== '' && (
            <span aria-hidden className="text-title">
              {t('dayAfter')}
            </span>
          )}
        </p>
      </div>
      <JourneyWeight weight={journey.weight} phase={view.phase} today={today} marks={weightMarks} />
      <CompareTable journey={journey} />
      <FunFactCard view={view} />
      <LiftList view={view} />
      <ConsistencyGrid journey={journey} today={today} />
      <MilestoneList view={view} />
      <section className="flex flex-col rounded-group bg-surface px-16">
        <KnownRow />
      </section>
    </>
  )
}
