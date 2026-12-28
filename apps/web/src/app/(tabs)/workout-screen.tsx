'use client'

import { BUILT_IN_EXERCISES, domainConfig, summarizeWeek } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { db, planStore } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { countHistory } from '@/db/workout-history'
import { LighterWeekCard } from '@/features/workout/lighter-week-card'
import { LighterWeekSheet } from '@/features/workout/lighter-week-sheet'
import { NextWorkout, useWorkoutOverview } from '@/features/workout/next-workout'
import { FirstPlanLink } from '@/features/workout/today-workout'
import { WeekCard } from '@/features/workout/week-card'
import { Chevron } from '@/ui/chevron'
import { Pressable, PressableLink } from '@/ui/pressable'

import { TabScreen } from './tab-screen'

const loadActivePlan = () => planStore.activePlan()
const countFinished = () => countHistory(db)

const linkRowClass = 'flex items-center justify-between gap-12 py-16'
const linkDetailClass = 'flex min-w-0 items-center gap-8 text-label text-ink-3'

export function WorkoutScreen() {
  const t = useTranslations('workout')
  const tLighterWeek = useTranslations('lighterWeek')
  const overview = useWorkoutOverview()
  const activePlan = useLiveQuery(loadActivePlan)
  const finished = useLiveQuery(countFinished)
  const [startingLighterWeek, setStartingLighterWeek] = useState(false)

  if (overview === undefined) return <TabScreen title={t('title')} />
  const { active, history, today, lighterWeek } = overview
  // Someone new is led to a plan first, as on Today (M7-95).
  const firstDay = !active && overview.upNext === null && history.length === 0
  // The workout in progress leads; otherwise the week comes before the start card.
  const week = history.length > 0 && <WeekCard week={summarizeWeek(history, today)} today={today} />
  return (
    <TabScreen title={t('title')}>
      {!active && week}
      {firstDay && (
        <section className="rounded-group bg-surface px-16">
          <FirstPlanLink />
        </section>
      )}
      <NextWorkout overview={overview} />
      {lighterWeek !== null && <LighterWeekCard week={lighterWeek} today={today} />}
      {!active && !firstDay && overview.upNext === null && (
        <PressableLink
          href="/workout/templates"
          className="flex items-center justify-between gap-12 rounded-group bg-surface p-16"
        >
          <span className="text-body text-ink">{t('pickTemplate')}</span>
          <span className="text-ink-3">
            <Chevron direction="right" />
          </span>
        </PressableLink>
      )}
      {active && week}
      <nav className="flex flex-col rounded-group bg-surface px-16">
        <PressableLink href="/workout/plans" className={linkRowClass}>
          <span className="shrink-0 text-body text-ink">{t('plans')}</span>
          <span className={linkDetailClass}>
            <span className="truncate">{activePlan ? activePlan.name : t('plansNone')}</span>
            <Chevron direction="right" />
          </span>
        </PressableLink>
        <PressableLink href="/workout/history" className={`${linkRowClass} border-t border-line`}>
          <span className="shrink-0 text-body text-ink">{t('history')}</span>
          <span className={linkDetailClass}>
            {finished !== undefined && (
              <span className="truncate">
                {finished > 0 ? t('historyCount', { count: finished }) : t('historyNone')}
              </span>
            )}
            <Chevron direction="right" />
          </span>
        </PressableLink>
        <PressableLink href="/workout/exercises" className={`${linkRowClass} border-t border-line`}>
          <span className="shrink-0 text-body text-ink">{t('library')}</span>
          <span className={linkDetailClass}>
            <span className="truncate">
              {t('libraryCount', { count: BUILT_IN_EXERCISES.length })}
            </span>
            <Chevron direction="right" />
          </span>
        </PressableLink>
        {/* The card above takes over while a lighter week runs. */}
        {history.length > 0 && lighterWeek === null && (
          <Pressable
            onClick={() => {
              setStartingLighterWeek(true)
            }}
            className={`${linkRowClass} border-t border-line text-left`}
          >
            <span className="shrink-0 text-body text-ink">{tLighterWeek('open')}</span>
            <span className={linkDetailClass}>
              <span className="truncate">
                {tLighterWeek('openDetail', { days: domainConfig.lighterWeek.days })}
              </span>
              <Chevron direction="right" />
            </span>
          </Pressable>
        )}
      </nav>
      <LighterWeekSheet
        open={startingLighterWeek}
        onClose={() => {
          setStartingLighterWeek(false)
        }}
      />
    </TabScreen>
  )
}
