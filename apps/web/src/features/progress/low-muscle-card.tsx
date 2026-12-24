'use client'

import {
  addDays,
  dismissedThisWeek,
  domainConfig,
  type LocalDate,
  muscleVolume,
  type TrainedMuscle,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useCallback } from 'react'

import { db, repositories } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { exerciseName, findLibraryEntry } from '@/features/exercises/library'
import { MuscleMap } from '@/features/exercises/muscle-map'
import { type ApplyPlanSets, PlanSets } from '@/features/plans/plan-sets'
import { readPlanFit } from '@/features/plans/read-plan-fit'
import { CloseIcon } from '@/ui/close-icon'
import { Pressable, PressableLink } from '@/ui/pressable'
import { Verdict } from '@/ui/verdict'

import { muscleLevels, useSetsFormat } from './muscle-section'

const loadDismissals = () => db.dismissals.where('card').equals('lowMuscle').toArray()

/**
 * The low-volume card on Today (M5-03, "Muscle map" in docs/design/progress.md):
 * a group trained directly in the last four weeks that stayed under the
 * effective band in each of the last two weeks, with its sets, the exercise
 * that trained it, and the change to the current plan that brings it back
 * (M9-06), a line that the plan has enough when it only needs to be followed
 * (M9-14), or a button to that group's exercises when the plan has none.
 * Dismissing it hides it until next Monday, kept in a synced row so every
 * device agrees (L-051). Today shows one suggestion at a time, so while this
 * card has nothing to say it renders `otherwise`, the next one in line, which
 * is told the group this card names even while it is put away.
 */
export function LowMuscleCard({
  today,
  onApplySets,
  otherwise,
}: {
  today: LocalDate
  onApplySets: ApplyPlanSets
  otherwise: (lowMuscle: TrainedMuscle | null) => ReactNode
}) {
  const t = useTranslations('today.lowMuscle')
  const tMuscle = useTranslations('muscle')
  const tMuscles = useTranslations('progress.muscles')
  const locale = useLocale()
  const formatSets = useSetsFormat()
  const read = useCallback(async () => {
    const { data, muscles, low, lowPlan } = await readPlanFit(today)
    if (low === null) return null
    const { days } = domainConfig.muscleVolume
    const recent = muscleVolume({ ...data, muscles, from: addDays(today, 1 - days), to: today })
    return { low, recent, plan: lowPlan, custom: data.custom }
  }, [today])
  const result = useLiveQuery(read)
  const dismissals = useLiveQuery(loadDismissals)
  if (result === undefined || dismissals === undefined) return null
  if (result === null) return otherwise(null)
  if (dismissedThisWeek(dismissals, today)) return otherwise(result.low.muscle)

  const { low, recent, plan, custom } = result
  const { days, directDays } = domainConfig.muscleVolume
  const { effective } = domainConfig.muscleVolume.zones
  const muscle = tMuscle(low.muscle)
  const [latest = 0, previous = 0] = low.weeklySets
  const entry = findLibraryEntry(low.exerciseId, custom)
  // Whole sets: half a set (a secondary muscle) is not something to add.
  const advice = {
    weeks: low.weeklySets.length,
    effective,
    directWeeks: directDays / 7,
    sets: Math.max(1, Math.ceil(effective - latest)),
  }

  return (
    <section
      aria-labelledby="low-muscle-heading"
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <div className="-mt-8 -mr-8 flex items-center justify-between gap-12">
        <h2 id="low-muscle-heading" className="text-label text-ink-2">
          {t('heading')}
        </h2>
        <Pressable
          aria-label={t('dismiss')}
          onClick={() => {
            void repositories.dismissals.create({
              card: 'lowMuscle',
              exerciseId: null,
              localDate: today,
            })
          }}
          className="shrink-0 rounded-full p-12 text-ink-3"
        >
          <CloseIcon />
        </Pressable>
      </div>
      <div className="flex items-center gap-16">
        <div className="flex min-w-0 flex-1 flex-col gap-8">
          <p className="text-section">{t('title', { muscle })}</p>
          <Verdict tone="attention" word={tMuscles('zone.low')}>
            {t('sets', { days, latest, previous })}
          </Verdict>
        </div>
        <div className="w-1/4 shrink-0">
          <MuscleMap
            levels={muscleLevels(recent)}
            selected={low.muscle}
            label={t('figureLabel', { days, muscle })}
          />
        </div>
      </div>
      <p className="text-body text-ink-2">
        {entry
          ? t('adviceWith', { ...advice, muscle, exercise: exerciseName(entry, locale) })
          : t('advice', advice)}
      </p>
      {plan?.kind === 'enough' ? (
        <p className="border-t border-line pt-12 text-body">
          {t('planEnough', {
            days: plan.daysPerWeek,
            sets: formatSets(plan.weeklySets),
            muscle,
          })}
        </p>
      ) : (
        plan !== null && <PlanSets advice={plan} custom={custom} onApply={onApplySets} />
      )}
      {plan?.kind !== 'add' && (
        <PressableLink
          href={`/workout/exercises#${low.muscle}`}
          className="rounded-full bg-sunk px-16 py-12 text-center text-body font-semibold text-ink"
        >
          {tMuscles('find', { muscle })}
        </PressableLink>
      )}
    </section>
  )
}
