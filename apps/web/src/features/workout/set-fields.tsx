'use client'

import {
  clockDigits,
  distanceUnitFor,
  exerciseLogType,
  formatClock,
  fromMeters,
  parseClock,
  stepClock,
  stepDistance,
  stepLevel,
  toMeters,
  type WeightUnit,
  weightStepFor,
  weightUnitSchema,
  type WorkoutSet,
} from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import type { Ref } from 'react'

import { repositories, weightSteps, weightUnits, workoutSession } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { Pressable } from '@/ui/pressable'
import { Stepper } from '@/ui/stepper'

import { parseDecimal, parseReps, parseWeight } from './entry'
import { type ExerciseInfo, formatWeight, isBodyweight } from './exercise-info'
import { type BarSettings, PlateRow } from './plate-row'

interface SetFieldsProps {
  set: WorkoutSet
  n: number
  exerciseId: string
  exercise: ExerciseInfo
  unit: WeightUnit
  // The plan's rep range ("12–15"), shown under the reps label; null without one.
  repRange?: string | null
  // Shows what to load on each side of the bar: for a set still to do.
  plates?: { settings: BarSettings | undefined }
  // The weight's text field.
  weightRef?: Ref<HTMLInputElement>
}

const loadWeightSteps = () => weightSteps.all()

// A set's values with big steppers, for the set panel of the workout in
// progress and for editing a set in history. Every tap is written to the
// device database. The rows follow the exercise's log type: weight and reps;
// added load and time for a hold; time, distance and machine level for cardio
// (M1-14). Times show as m:ss and are typed as digits filling from the right.
export function SetFields(props: SetFieldsProps) {
  switch (exerciseLogType(props.exercise)) {
    case 'weight_reps':
      return (
        <div className={grid}>
          <WeightRow {...props} />
          {props.plates !== undefined && (
            <PlateRow
              exerciseId={props.exerciseId}
              exercise={props.exercise}
              weightKg={props.set.weightKg}
              unit={props.unit}
              settings={props.plates.settings}
            />
          )}
          <RepsRow {...props} />
        </div>
      )
    case 'duration':
      return (
        <div className={grid}>
          <WeightRow {...props} />
          <TimeRow {...props} />
        </div>
      )
    case 'cardio':
      return (
        <div className={grid}>
          <TimeRow {...props} />
          <DistanceRow {...props} />
          <LevelRow {...props} />
        </div>
      )
  }
}

const grid = 'grid grid-cols-[auto_1fr] items-center gap-x-12 gap-y-8'

// A row label that names both units with the current one in ink; a tap
// switches the exercise to the other unit.
function UnitSwitch({
  exerciseId,
  word,
  units,
  current,
  switchLabel,
}: {
  exerciseId: string
  word: string
  units: readonly [string, string]
  current: WeightUnit
  switchLabel: string
}) {
  const otherUnit = current === 'kg' ? 'lb' : 'kg'
  return (
    <Pressable
      onClick={() => {
        void weightUnits.set(exerciseId, otherUnit)
      }}
      aria-label={switchLabel}
      className="tap-area flex flex-col items-start py-4 text-label"
    >
      <span className="text-ink-3">{word}</span>
      <span className="flex gap-4" aria-hidden>
        {weightUnitSchema.options.map((option, index) => (
          <span
            key={option}
            className={option === current ? 'font-semibold text-ink' : 'text-ink-3'}
          >
            {units[index]}
          </span>
        ))}
      </span>
    </Pressable>
  )
}

// The weight is shown and typed in the exercise's unit; tapping the weight
// label switches it between kg and lb for this exercise, and a weight in
// pounds shows its kg beneath.
function WeightRow({ set, n, exerciseId, exercise, unit, weightRef }: SetFieldsProps) {
  const t = useTranslations('workout')
  // The user's step for this equipment (Settings, M4-09), else the default.
  const customSteps = useLiveQuery(loadWeightSteps)
  const step = weightStepFor(exercise.equipment, unit, customSteps)
  const bodyweight = isBodyweight(exercise.equipment) || exerciseLogType(exercise) === 'duration'
  const bodyweightOnly = bodyweight && set.weightKg === 0
  const otherUnit = unit === 'kg' ? 'lb' : 'kg'

  return (
    <>
      <UnitSwitch
        exerciseId={exerciseId}
        word={bodyweight ? t('colLoad') : t('colWeight')}
        units={[t('unit.kg'), t('unit.lb')]}
        current={unit}
        switchLabel={t('unitSwitch', { unit: t(`unit.${otherUnit}`) })}
      />
      <Stepper
        value={bodyweightOnly ? t('bodyweight') : formatWeight(set.weightKg, unit)}
        // Inside the track, so the switch to lb does not push what is below.
        note={
          unit === 'lb' && set.weightKg > 0
            ? t('inKg', { weight: formatWeight(set.weightKg, 'kg') })
            : undefined
        }
        editValue={bodyweightOnly ? '' : formatWeight(set.weightKg, unit)}
        inputMode="decimal"
        label={t('weightLabel', { n })}
        inputRef={weightRef}
        onEnter={(text) => {
          const weightKg = parseWeight(text === '' && bodyweight ? '0' : text, unit)
          if (weightKg !== null) void workoutSession.setWeight(set.id, weightKg)
        }}
        canDecrease={set.weightKg > 0}
        decreaseLabel={t('weightDown', { n })}
        increaseLabel={t('weightUp', { n })}
        onStep={(direction) => {
          void workoutSession.stepWeight(set.id, step, direction, unit)
        }}
      />
    </>
  )
}

function RepsRow({ set, n, repRange = null }: SetFieldsProps) {
  const t = useTranslations('workout')
  return (
    <>
      <span className="flex flex-col items-start py-4 text-label text-ink-3">
        {t('colReps')}
        {repRange !== null && <span className="num">{t('targetShort', { reps: repRange })}</span>}
      </span>
      <Stepper
        value={String(set.reps)}
        editValue={String(set.reps)}
        inputMode="numeric"
        label={t('repsLabel', { n })}
        onEnter={(text) => {
          const reps = parseReps(text)
          if (reps !== null) void repositories.workoutSets.update(set.id, { reps })
        }}
        canDecrease={set.reps > 0}
        decreaseLabel={t('repsDown', { n })}
        increaseLabel={t('repsUp', { n })}
        onStep={(direction) => {
          void workoutSession.stepReps(set.id, direction)
        }}
      />
    </>
  )
}

function TimeRow({ set, n, exercise }: SetFieldsProps) {
  const t = useTranslations('workout')
  const logType = exerciseLogType(exercise)
  const seconds = set.durationS ?? 0
  return (
    <>
      <span className="flex flex-col items-start py-4 text-label text-ink-3">
        {t('colTime')}
        <span>{t('clockHint')}</span>
      </span>
      <Stepper
        value={formatClock(seconds)}
        editValue={clockDigits(seconds)}
        inputMode="numeric"
        label={t('timeLabel', { n })}
        onEnter={(text) => {
          const durationS = parseClock(text)
          if (durationS !== null) void repositories.workoutSets.update(set.id, { durationS })
        }}
        canDecrease={seconds > stepClock(0, logType, 1)}
        decreaseLabel={t('timeDown', { n })}
        increaseLabel={t('timeUp', { n })}
        onStep={(direction) => {
          void workoutSession.adjustSet(set.id, (stored) => ({
            durationS: stepClock(stored.durationS ?? 0, logType, direction),
          }))
        }}
      />
    </>
  )
}

// Distance is optional: "—" until set, and stepping below 0.1 clears it. It
// follows the exercise's unit system, so the same label switch as weight
// turns km into miles.
function DistanceRow({ set, n, exerciseId, unit }: SetFieldsProps) {
  const t = useTranslations('workout')
  const distanceUnit = distanceUnitFor(unit)
  const other = distanceUnitFor(unit === 'kg' ? 'lb' : 'kg')
  const shown = set.distanceM === null ? '' : String(fromMeters(set.distanceM, distanceUnit))
  return (
    <>
      <UnitSwitch
        exerciseId={exerciseId}
        word={t('colDistance')}
        units={[t('distanceUnit.km'), t('distanceUnit.mi')]}
        current={unit}
        switchLabel={t('distanceSwitch', { unit: t(`distanceUnit.${other}`) })}
      />
      <Stepper
        value={shown}
        editValue={shown}
        inputMode="decimal"
        label={t('distanceLabel', { n })}
        onEnter={(text) => {
          // 600 mi is still under the schema's 1000 km and far above any set.
          const value = parseDecimal(text, 600)
          if (value === null) return
          const distanceM = value === 0 ? null : toMeters(value, distanceUnit)
          void repositories.workoutSets.update(set.id, { distanceM })
        }}
        canDecrease={set.distanceM !== null}
        decreaseLabel={t('distanceDown', { n })}
        increaseLabel={t('distanceUp', { n })}
        onStep={(direction) => {
          void workoutSession.adjustSet(set.id, (stored) => ({
            distanceM: stepDistance(stored.distanceM, distanceUnit, direction),
          }))
        }}
      />
    </>
  )
}

// The machine's level, optional like distance.
function LevelRow({ set, n }: SetFieldsProps) {
  const t = useTranslations('workout')
  const shown = set.level === null ? '' : String(set.level)
  return (
    <>
      <span className="py-4 text-label text-ink-3">{t('colLevel')}</span>
      <Stepper
        value={shown}
        editValue={shown}
        inputMode="decimal"
        label={t('levelLabel', { n })}
        onEnter={(text) => {
          const value = parseDecimal(text, 100)
          if (value === null) return
          void repositories.workoutSets.update(set.id, { level: value === 0 ? null : value })
        }}
        canDecrease={set.level !== null}
        decreaseLabel={t('levelDown', { n })}
        increaseLabel={t('levelUp', { n })}
        onStep={(direction) => {
          void workoutSession.adjustSet(set.id, (stored) => ({
            level: stepLevel(stored.level, direction),
          }))
        }}
      />
    </>
  )
}
