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
import { type ReactNode, useEffect, useState } from 'react'

import { SEPARATOR } from '@/i18n/keep-together'
import { db, weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { WorkoutSummaryDetail } from '@/db/workout-summary'
import { RecordTag } from '@/ui/record-tag'
import { RollingNumber } from '@/ui/rolling-number'
import { SettleGate } from '@/ui/settle-gate'
import { useArrived } from '@/ui/use-arrived'

import { exerciseName } from '../exercises/library'
import { StandingLine } from '../standing/standing'
import { WorkoutMilestones } from '../journey/workout-milestones'
import { useDurationText } from './duration'
import { findExercise, formatWeight } from './exercise-info'
import { clearJustFinished, isJustFinished } from './just-finished'
import { type SetText, setTextFor } from './set-text'

// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()
const loadWeightUnits = () => weightUnits.all()

// The volume, which rolls up from zero when the workout has just ended. The
// zeros fill every place, since a place that is new does not roll.
function Volume({ workoutId, value }: { workoutId: string; value: string }) {
  const [rolls] = useState(() => isJustFinished(workoutId))
  const arrived = useArrived()
  useEffect(clearJustFinished, [])
  return rolls ? <RollingNumber value={arrived ? value : value.replace(/\d/g, '0')} /> : value
}

// What a workout added up to: volume first, compared with the last time the
// same plan day was done, then each exercise with its top set and record.
// Shown when a workout ends and in history, where
// `setList` adds each exercise's sets below its record; `setText` formats
// them, and `action` stands at the end of the line above them. `children` are the page's buttons below
// the exercises: they appear with them, so none moves under a finger.
export function WorkoutSummaryView({
  state,
  setList,
  action,
  children,
}: {
  state: WorkoutSummaryDetail
  action?: (exercise: ExerciseSummary) => ReactNode
  setList?: (exercise: ExerciseSummary, setText: SetText) => ReactNode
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
  // A workout cut short states how far it got instead of a drop in volume.
  const planned = summary.cutShort?.total ? summary.cutShort : null
  const volumeChange = planned === null ? (comparison?.volumeChange ?? null) : null

  const duration = useDurationText()
  const figures = [
    ...(summary.durationS === null
      ? []
      : [{ label: t('duration'), value: duration(summary.durationS) }]),
    {
      label: t('sets'),
      value:
        planned === null
          ? String(summary.setsDone)
          : t('setsOfPlanned', { done: planned.done, total: planned.total }),
    },
    { label: t('records'), value: String(summary.recordCount) },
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
                <span className="num text-title text-ink">
                  <Volume workoutId={state.workout.id} value={number.format(summary.volumeKg)} />
                </span>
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
        {figures.map(({ label, value }) => (
          <div key={label} className="flex flex-col gap-4">
            <dt className="text-label text-ink-3">{label}</dt>
            <dd className="num text-body font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>
      <WorkoutMilestones workoutId={state.workout.id} />
      {exercises.length === 0 && <p className="text-body text-ink-2">{t('none')}</p>}
      <ul className="flex flex-col gap-8">
        {exercises.map((exerciseSummary) => {
          const { slot, topSet, record } = exerciseSummary
          const exercise = findExercise(slot.exerciseId, custom)
          const unit = units?.get(slot.exerciseId) ?? 'kg'
          const logType = exerciseLogType(exercise)
          const unitLabel = tWorkout(`unit.${unit}`)
          const setText = setTextFor(exercise, unit, tWorkout)
          const topDeltaKg =
            logType === 'cardio' ? 0 : (comparison?.topWeightDeltaKg.get(slot.id) ?? 0)
          const moreReps = comparison?.topRepsDelta.get(slot.id) ?? 0
          // The top set is shown once: a record on it adds the tag beside it and
          // its reason to the second line; a record on another set keeps a row.
          const onTop = record !== null && record.set.id === topSet?.id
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
            ...(moreReps > 0 ? [t('topReps', { reps: moreReps })] : []),
            ...(onTop ? [recordText(record.kind, record.set, unit, unitLabel)] : []),
          ]
          // Cardio reads as its totals ("25:00 · 3.2 km"), the other log
          // types as their top set.
          const headline =
            topSet === null
              ? null
              : logType === 'cardio'
                ? {
                    label: null,
                    text: setText.full({
                      ...topSet,
                      durationS: totalS,
                      distanceM: sumOrNull(exerciseSummary.sets.map((set) => set.distanceM)),
                      level: null,
                    }),
                  }
                : {
                    label: logType === 'duration' ? t('best') : t('top'),
                    text: setText.full(topSet),
                  }
          return (
            <li key={slot.id} className="flex flex-col gap-12 rounded-group bg-surface p-16">
              <div className="flex flex-col gap-4">
                <div className="flex items-baseline justify-between gap-8">
                  <h2 className="text-body font-semibold text-ink">
                    {exerciseName(exercise, locale)}
                  </h2>
                  {headline && (
                    <p className="flex shrink-0 items-baseline gap-8 text-label text-ink-3">
                      {onTop && <RecordTag>{t('newRecord')}</RecordTag>}
                      <span>
                        {headline.label}{' '}
                        <span className="num text-body text-ink">{headline.text}</span>
                      </span>
                    </p>
                  )}
                </div>
                <div className="flex items-center justify-between gap-8">
                  <p className="text-label text-ink-3">{details.join(SEPARATOR)}</p>
                  {action?.(exerciseSummary)}
                </div>
              </div>
              {record !== null && !onTop && (
                <div className="flex flex-wrap items-center gap-8">
                  <RecordTag>{t('newRecord')}</RecordTag>
                  <span className="num text-body text-ink">{setText.full(record.set)}</span>
                  <span className="text-label text-ink-2">
                    {recordText(record.kind, record.set, unit, unitLabel)}
                  </span>
                </div>
              )}
              <StandingLine exerciseId={slot.exerciseId} workout={state.workout} />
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
