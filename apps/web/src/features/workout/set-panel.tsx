'use client'

import { exerciseLogType, formatClock, type WeightUnit, type WorkoutSet } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useRef, useState } from 'react'

import { repositories } from '@/db/client'

import { Button } from '@/ui/button'
import { Pressable } from '@/ui/pressable'

import { exerciseName } from '../exercises/library'
import type { ExerciseInfo } from './exercise-info'
import { useElapsedS } from './session-header'
import type { BarSettings } from './plate-row'
import { SetFields } from './set-fields'
import { useSetText } from './set-text'

interface SetPanelProps {
  set: WorkoutSet
  // The set's number and "Set 2/3" or "Warm-up 1/3".
  n: number
  place: string
  exerciseId: string
  exercise: ExerciseInfo
  // The exercise's place in its superset ("A1"); null when it stands alone.
  supersetLabel: string | null
  unit: WeightUnit
  // The plan's rep range for this exercise; null when it has none.
  repRange: string | null
  barSettings: BarSettings | undefined
  countdown: ReactNode
  // The weight is still to be entered (`asksWeight`).
  asksWeight: boolean
  // Whether the countdown shows a rest now.
  resting: boolean
  onDetails: () => void
  // Completes the set; the caller also starts the rest after it.
  onComplete: () => void
}

// The selected set's values (`SetFields`), with the complete button in the
// thumb zone. The button spells out what it will log ("62.5 kg × 8", "0:45").
// While the weight of a new exercise is missing it opens the keypad for it, once:
// a second tap completes the set at 0, for a sled or a bar without plates.
export function SetPanel({
  set,
  n,
  place,
  exerciseId,
  exercise,
  supersetLabel,
  unit,
  repRange,
  barSettings,
  asksWeight,
  countdown,
  resting,
  onDetails,
  onComplete,
}: SetPanelProps) {
  const t = useTranslations('workout')
  const tKind = useTranslations('setKind')
  const locale = useLocale()
  const text = useSetText(exercise, unit)
  // A hold can be timed by the app; the start of the running timer, or null.
  const hold = exerciseLogType(exercise) === 'duration'
  const [timerStart, setTimerStart] = useState<string | null>(null)
  const weightField = useRef<HTMLInputElement>(null)
  const [asked, setAsked] = useState(false)
  const asking = asksWeight && !asked
  const details = t(exerciseLogType(exercise) === 'cardio' ? 'detailsCardio' : 'details')

  return (
    <div className="set-panel dock-panel flex flex-col gap-12 rounded-group bg-surface p-16">
      <div className="flex items-center gap-8">
        {/* A long name is cut; the set's place never is. */}
        <p className="flex min-w-0 flex-1 text-label font-semibold whitespace-pre text-accent">
          <span className="truncate">
            {supersetLabel !== null && `${supersetLabel} · `}
            {exerciseName(exercise, locale)}
          </span>
          <span className="shrink-0"> · {place}</span>
          {set.kind !== 'working' && set.kind !== 'warmup' && (
            <span className="truncate"> · {tKind(set.kind)}</span>
          )}
        </p>
        {countdown}
        {/* During a rest the button gives its words' room to the countdown. */}
        <Pressable
          onClick={onDetails}
          aria-label={details}
          className="-my-8 shrink-0 py-8 text-label font-semibold text-ink"
        >
          <span className="block rounded-full bg-sunk px-12 py-8">
            {resting ? (
              <svg viewBox="0 0 24 24" aria-hidden className="h-16 w-20 fill-current">
                <circle cx="5" cy="12" r="1.75" />
                <circle cx="12" cy="12" r="1.75" />
                <circle cx="19" cy="12" r="1.75" />
              </svg>
            ) : (
              details
            )}
          </span>
        </Pressable>
      </div>
      {timerStart === null ? (
        <>
          <SetFields
            set={set}
            n={n}
            exerciseId={exerciseId}
            exercise={exercise}
            unit={unit}
            // The range is for the working sets.
            repRange={set.kind === 'warmup' ? null : repRange}
            plates={{ settings: barSettings }}
            weightRef={weightField}
          />
          <div className="flex gap-8">
            {hold && (
              <Button
                kind="second"
                onClick={() => {
                  setTimerStart(new Date().toISOString())
                }}
                aria-label={t('holdStart', { n })}
                className="flex items-center gap-8"
              >
                <svg viewBox="0 0 24 24" aria-hidden className="size-16 fill-current">
                  <path d="M8 5.5v13l10.5-6.5z" />
                </svg>
                {t('holdTimer')}
              </Button>
            )}
            <Button
              kind="main"
              onClick={() => {
                if (!asking) {
                  onComplete()
                  return
                }
                setAsked(true)
                // In the tap itself, or iOS shows no keypad.
                weightField.current?.focus({ preventScroll: true })
              }}
              aria-label={
                asking ? undefined : t(set.kind === 'warmup' ? 'completeWarmUp' : 'complete', { n })
              }
              className="flex-1"
            >
              {asking ? (
                t('enterWeight')
              ) : (
                <>
                  {t('completeValues')}
                  <span className="num">
                    {' · '}
                    {text.full(set)}
                  </span>
                </>
              )}
            </Button>
          </div>
        </>
      ) : (
        <HoldTimer
          startedAt={timerStart}
          targetS={set.durationS}
          n={n}
          onCancel={() => {
            setTimerStart(null)
          }}
          onStop={(durationS) => {
            void repositories.workoutSets.update(set.id, { durationS }).then(() => {
              setTimerStart(null)
              onComplete()
            })
          }}
        />
      )}
    </div>
  )
}

// A hold timed by the app (M1-14): the time counts up from the tap on
// "Time it", against the set's prefilled time as its target; stopping stores the
// time held and completes the set in one tap. The time is read from the
// clock, not counted in ticks, so it stays right while the app is hidden.
function HoldTimer({
  startedAt,
  targetS,
  n,
  onCancel,
  onStop,
}: {
  startedAt: string
  targetS: number | null
  n: number
  onCancel: () => void
  onStop: (durationS: number) => void
}) {
  const t = useTranslations('workout')
  const elapsedS = Math.max(0, Math.floor(useElapsedS(startedAt)))
  const reached = targetS !== null && elapsedS >= targetS
  return (
    <>
      <div className="flex flex-col items-center gap-4 py-8" role="timer" aria-live="off">
        <span className="num text-title text-ink">{formatClock(elapsedS)}</span>
        {targetS !== null && (
          <span className={`num text-label ${reached ? 'text-accent' : 'text-ink-3'}`}>
            {t('holdTarget', { time: formatClock(targetS) })}
          </span>
        )}
      </div>
      <div className="flex gap-8">
        <Button kind="second" onClick={onCancel}>
          {t('holdCancel')}
        </Button>
        <Button
          kind="main"
          onClick={() => {
            onStop(Math.max(1, elapsedS))
          }}
          aria-label={t('holdStop', { n })}
          className="flex-1"
        >
          {t('holdStopValues')}
          <span className="num"> · {formatClock(Math.max(1, elapsedS))}</span>
        </Button>
      </div>
    </>
  )
}
