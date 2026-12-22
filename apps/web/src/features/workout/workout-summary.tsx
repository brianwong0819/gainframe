'use client'

import {
  cardioEnergy,
  compareSummaries,
  estimateOneRepMax,
  type Exercise,
  exerciseLogType,
  formatClock,
  type LogType,
  type ExerciseSummary,
  type RecordKind,
  type WeightUnit,
  type WorkoutSet,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { db, weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { WorkoutSummaryDetail } from '@/db/workout-summary'
import { SettleGate } from '@/ui/settle-gate'

import { exerciseName } from '../exercises/library'
import { StandingLine } from '../standing/standing'
import { WorkoutMilestones } from '../journey/workout-milestones'
import { useDurationText } from './duration'
import { findExercise, formatWeight } from './exercise-info'
import { setTextFor } from './set-text'

// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()
const loadWeightUnits = () => weightUnits.all()

// What a workout added up to: volume first, compared with the last time the
// same plan day was done, then each exercise with its top set and records.
// Shown when a workout ends and in history, where
// `setList` adds each exercise's sets below its records; `setText` formats a
// set as the summary does ("80 kg × 5"). `children` are the page's buttons below
// the exercises: they appear with them, so none moves under a finger.
export function WorkoutSummaryView({
  state,
  setList,
  children,
}: {
  state: WorkoutSummaryDetail
  setList?: (exercise: ExerciseSummary, setText: (set: WorkoutSet) => string) => ReactNode
  children: ReactNode
}) {
  const t = useTranslations('summary')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const custom = useLiveQuery(allCustomExercises) ?? []
  const units = useLiveQuery(loadWeightUnits)
  const { summary, previous, dayName, lighter } = state
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const comparison = previous === null ? null : compareSummaries(summary, previous)
  const volumeChange = comparison?.volumeChange ?? null

  const duration = useDurationText()
  const figures = [
    { label: t('duration'), value: duration(summary.durationS ?? 0) },
    { label: t('sets'), value: String(summary.setsDone) },
    { label: t('records'), value: String(summary.recordCount), anchor: true },
  ]

  const exercises = summary.exercises.filter(({ setsDone }) => setsDone > 0)
  // The gate shows the figures, the milestone line and the exercises
  // together once their reads return, so the line does not push the rest down.
  return (
    <SettleGate>
      <dl className="flex flex-wrap gap-x-28 gap-y-16 rounded-group bg-surface p-16">
        {/* Holds and cardio add no volume, so a workout of only those leaves it out. */}
        {summary.volumeKg > 0 && (
          <div className="flex w-full flex-col gap-4">
            <dt className="text-label text-ink-3">{t('volume')}</dt>
            <dd className="flex flex-wrap items-baseline gap-8">
              <span>
                <span className="num text-title text-ink">{number.format(summary.volumeKg)}</span>
                <span className="text-label text-ink-3"> {tWorkout('unit.kg')}</span>
              </span>
              {lighter && <span className="text-label text-ink-2">{t('lighterWeek')}</span>}
              {volumeChange !== null && (
                <span
                  className={
                    volumeChange > 0
                      ? 'rounded-full bg-accent px-8 text-label font-semibold text-accent-ink'
                      : 'text-label text-ink-2'
                  }
                >
                  <span className="num">{percent.format(volumeChange)}</span>{' '}
                  {dayName === null ? t('vsLast') : t('vsLastDay', { day: dayName })}
                </span>
              )}
            </dd>
          </div>
        )}
        {figures.map(({ label, value, anchor }) => (
          <div key={label} className="flex flex-col gap-4">
            <dt className="text-label text-ink-3">{label}</dt>
            <dd className="num text-body font-semibold text-ink" data-celebration-anchor={anchor}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <WorkoutMilestones workoutId={state.workout.id} />
      {exercises.length === 0 && <p className="text-body text-ink-2">{t('none')}</p>}
      <ul className="flex flex-col gap-8">
        {exercises.map((exerciseSummary) => {
          const { slot, topSet, records } = exerciseSummary
          const exercise = findExercise(slot.exerciseId, custom)
          const unit = units?.get(slot.exerciseId) ?? 'kg'
          const logType = exerciseLogType(exercise)
          const unitLabel = tWorkout(`unit.${unit}`)
          const setText = setTextFor(exercise, unit, tWorkout).full
          const topDeltaKg =
            logType === 'cardio' ? 0 : (comparison?.topWeightDeltaKg.get(slot.exerciseId) ?? 0)
          // The top set is shown once: a record on it adds the tag beside it and
          // its reasons to the second line; records on other sets keep a row.
          const topRecord = topSet ? records.find(({ set }) => set.id === topSet.id) : undefined
          const otherRecords = records.filter(({ set }) => set.id !== topSet?.id)
          const totalS = exerciseSummary.sets.reduce((sum, set) => sum + (set.durationS ?? 0), 0)
          const details = [
            ...exerciseLine(exerciseSummary, logType, totalS),
            ...(topDeltaKg === 0
              ? []
              : [
                  t('topDelta', {
                    delta: `${topDeltaKg > 0 ? '+' : '−'}${formatWeight(Math.abs(topDeltaKg), unit)} ${unitLabel}`,
                  }),
                ]),
            ...(topRecord?.kinds.map((kind) => recordText(kind, topRecord.set, unit, unitLabel)) ??
              []),
          ]
          // Cardio reads as its totals ("25:00 · 3.2 km"), the other log
          // types as their top set.
          const headline =
            topSet === null
              ? null
              : logType === 'cardio'
                ? {
                    label: null,
                    text: setText({
                      ...topSet,
                      durationS: totalS,
                      distanceM: sumOrNull(exerciseSummary.sets.map((set) => set.distanceM)),
                      level: null,
                    }),
                  }
                : { label: logType === 'duration' ? t('best') : t('top'), text: setText(topSet) }
          return (
            <li key={slot.id} className="flex flex-col gap-8 rounded-group bg-surface p-16">
              <div className="flex flex-col gap-4">
                <div className="flex items-baseline justify-between gap-8">
                  <h2 className="text-body font-semibold text-ink">
                    {exerciseName(exercise, locale)}
                  </h2>
                  {headline && (
                    <p className="flex shrink-0 items-baseline gap-8 text-label text-ink-3">
                      {topRecord && (
                        <span className="rounded-full bg-accent px-8 font-semibold text-accent-ink">
                          {t('newRecord')}
                        </span>
                      )}
                      <span>
                        {headline.label}{' '}
                        <span className="num text-body text-ink">{headline.text}</span>
                      </span>
                    </p>
                  )}
                </div>
                <p className="text-label text-ink-3">{details.join(' · ')}</p>
              </div>
              {otherRecords.map(({ set, kinds }) => (
                <div key={set.id} className="flex flex-wrap items-center gap-8">
                  <span className="rounded-full bg-accent px-8 text-label font-semibold text-accent-ink">
                    {t('newRecord')}
                  </span>
                  <span className="num text-body text-ink">{setText(set)}</span>
                  <span className="text-label text-ink-2">
                    {kinds.map((kind) => recordText(kind, set, unit, unitLabel)).join(' · ')}
                  </span>
                </div>
              ))}
              <StandingLine exerciseId={slot.exerciseId} date={state.workout.localDate} />
              {setList?.(exerciseSummary, setText)}
            </li>
          )
        })}
      </ul>
      {children}
    </SettleGate>
  )

  function recordText(
    kind: RecordKind,
    set: WorkoutSet,
    unit: WeightUnit,
    unitLabel: string,
  ): string {
    switch (kind) {
      case 'e1rm': {
        const e1rm = estimateOneRepMax(set.weightKg, set.reps) ?? set.weightKg
        return t('recordE1rm', { weight: `${formatWeight(e1rm, unit)} ${unitLabel}` })
      }
      case 'reps':
        return t('recordReps')
      case 'hold':
        return t('recordHold')
    }
  }

  // The line under an exercise's name: sets and volume, a hold's time in all,
  // or cardio's set count (when more than one), level, heart rate and energy
  // (the machine's figure, else an estimate marked as one).
  function exerciseLine(
    { setsDone, volumeKg, sets }: ExerciseSummary,
    logType: LogType,
    totalS: number,
  ): string[] {
    switch (logType) {
      case 'weight_reps':
        return [t('exerciseLine', { sets: setsDone, volume: number.format(volumeKg) })]
      case 'duration':
        return [t('holdLine', { sets: setsDone, time: formatClock(totalS) })]
      case 'cardio': {
        const levels = sets.flatMap((set) => (set.level === null ? [] : [set.level]))
        const heartRate = averageOrNull(sets.map((set) => set.avgHeartRateBpm))
        const energy = cardioEnergy(sets, state.bodyWeightKg)
        return [
          ...(setsDone > 1 ? [t('cardioSets', { sets: setsDone })] : []),
          ...(levels.length > 0 ? [tWorkout('levelValue', { level: Math.max(...levels) })] : []),
          ...(heartRate === null ? [] : [t('heartRate', { bpm: Math.round(heartRate) })]),
          ...(energy === null
            ? []
            : [
                t(energy.estimated ? 'energyEstimated' : 'energy', {
                  kcal: number.format(energy.kcal),
                }),
              ]),
        ]
      }
    }
  }
}

function sumOrNull(values: readonly (number | null)[]): number | null {
  const known = values.filter((value) => value !== null)
  return known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0)
}

function averageOrNull(values: readonly (number | null)[]): number | null {
  const known = values.filter((value) => value !== null)
  return known.length === 0 ? null : (sumOrNull(known) ?? 0) / known.length
}
