'use client'

import type { Progression, WeightUnit, WorkoutSet } from '@gainframe/shared'
import { motion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'

import type { SlotState } from '@/db/workout-session'
import { fade, pop } from '@/ui/motion'
import { Pressable } from '@/ui/pressable'
import { RollingNumber } from '@/ui/rolling-number'

import { ExerciseInfoButton } from '../exercises/exercise-info-button'
import { exerciseName } from '../exercises/library'
import { formatRepRange } from '../plans/item-edit'
import { type ExerciseInfo, formatSetWeight, isBodyweight } from './exercise-info'

interface SetTableProps {
  state: SlotState
  exercise: ExerciseInfo
  unit: WeightUnit
  selectedId: string | null
  onSelect: (set: WorkoutSet, n: number) => void
  // `anchor` is the tapped check, where the celebration starts.
  onToggle: (set: WorkoutSet, anchor: Element) => void
  // The sets of this slot that set a record, tagged "New PR".
  recordIds: ReadonlySet<string>
  onAddSet: () => void
  // Opens the exercise's actions: move, superset, note, remove.
  onActions: () => void
  // Opens the exercise's detail; null for an exercise that cannot be found.
  onInfo: (() => void) | null
  // The exercise's place in its superset ("A1"); null when it stands alone.
  supersetLabel: string | null
}

const columns = 'grid grid-cols-[2fr_3fr_3fr_3fr_auto] items-center gap-8'

// The prototype's check: the accent disc pops in with `pop` and the tick draws
// itself. The tick also fades, because a zero-length path with round caps
// still draws a dot. Rows that load already done appear done, without the animation.
function Check({ done }: { done: boolean }) {
  return (
    <span className="relative flex size-40 items-center justify-center rounded-full border border-line">
      <motion.span
        className="absolute -inset-px rounded-full bg-accent"
        initial={false}
        animate={{ opacity: done ? 1 : 0, scale: done ? 1 : 0.6 }}
        transition={{ scale: pop, opacity: fade }}
      />
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="relative size-20 fill-none stroke-current text-accent-ink"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <motion.path
          d="M6 12.5l4 4L18 8"
          initial={false}
          animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
          transition={{ pathLength: pop, opacity: fade }}
        />
      </svg>
    </span>
  )
}

// One exercise of the workout: its sets with last time's numbers beside them.
// Tapping a row selects the set for the panel, or opens a done set's details;
// the check completes it.
export function SetTable({
  state,
  exercise,
  unit,
  selectedId,
  onSelect,
  onToggle,
  onAddSet,
  onActions,
  onInfo,
  supersetLabel,
  recordIds,
}: SetTableProps) {
  const t = useTranslations('workout')
  const tShort = useTranslations('setKindShort')
  const locale = useLocale()
  const bodyweight = isBodyweight(exercise.equipment)
  const unitLabel = t(`unit.${unit}`)
  const weight = (kg: number) => formatSetWeight(kg, unit, bodyweight, t('bodyweight'))
  // The plan's rep range and the heaviest weight so far, as targets to beat.
  const { slot, bestKg } = state
  const hints = [
    slot.repsMin !== null && slot.repsMax !== null
      ? t('target', { reps: formatRepRange({ repsMin: slot.repsMin, repsMax: slot.repsMax }) })
      : null,
    bestKg !== null && bestKg > 0 ? t('best', { weight: `${weight(bestKg)} ${unitLabel}` }) : null,
  ].filter((hint) => hint !== null)
  const progression = state.progression === null ? null : progressionLine(state.progression)

  // Why today's sets start where they do (M4-10), from earlier workouts.
  function progressionLine(p: Progression): string {
    switch (p.kind) {
      case 'heavier':
        return t('progressionHeavier', {
          sets: p.sets,
          reps: p.reps,
          workouts: p.workouts,
          step: String(p.step),
          unit: t(`unit.${p.unit}`),
        })
      case 'moreReps':
        return t('progressionMoreReps', {
          sets: p.sets,
          reps: p.reps,
          workouts: p.workouts,
          add: p.addReps,
        })
      case 'building':
        return t('progressionBuilding', {
          sets: p.sets,
          reps: p.reps,
          left: p.workouts - p.done,
          then: p.then,
        })
      case 'hold':
        return t('progressionHold', { reps: p.reps, workouts: p.workouts })
    }
  }

  return (
    <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
      <div className="flex items-start justify-between gap-12">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-8">
            {supersetLabel !== null && (
              <span className="num shrink-0 rounded-full bg-accent px-8 text-label font-semibold text-accent-ink">
                {supersetLabel}
              </span>
            )}
            <h2 className="text-body font-semibold text-ink">{exerciseName(exercise, locale)}</h2>
            {onInfo && (
              <ExerciseInfoButton
                label={t('exerciseDetail', { name: exerciseName(exercise, locale) })}
                onClick={onInfo}
              />
            )}
          </div>
          {hints.length > 0 && <p className="text-label text-ink-3">{hints.join(' · ')}</p>}
          {progression !== null && <p className="text-label text-ink-3">{progression}</p>}
          {slot.planNote !== null && (
            <p className="text-label whitespace-pre-line text-ink-2">
              <span className="text-ink-3">{t('planNoteLabel')} · </span>
              {slot.planNote}
            </p>
          )}
          {slot.note !== null && (
            <p className="text-label whitespace-pre-line text-ink-2">
              {slot.planNote !== null && (
                <span className="text-ink-3">{t('todayNoteLabel')} · </span>
              )}
              {slot.note}
            </p>
          )}
        </div>
        <Pressable
          onClick={onActions}
          aria-label={t('exerciseActions', { name: exerciseName(exercise, locale) })}
          className="-m-8 shrink-0 rounded-full p-8 text-ink-2"
        >
          <svg viewBox="0 0 24 24" aria-hidden className="size-20 fill-current">
            <circle cx="5" cy="12" r="1.75" />
            <circle cx="12" cy="12" r="1.75" />
            <circle cx="19" cy="12" r="1.75" />
          </svg>
        </Pressable>
      </div>
      <div className={`${columns} text-label text-ink-3`} aria-hidden>
        <span>{t('colSet')}</span>
        <span>{t('colLast')}</span>
        <span>
          {bodyweight ? t('colLoad') : t('colWeight')} {unitLabel}
        </span>
        <span>{t('colReps')}</span>
        <span className="box-content w-40 px-4" />
      </div>
      <ol className="flex flex-col">
        {state.sets.map((set, index) => {
          const n = index + 1
          const last = state.previous[index]
          const done = set.completedAt !== null
          return (
            <li
              key={set.id}
              className={`${columns} rounded-ctl ${set.id === selectedId ? 'bg-accent-wash' : ''}`}
            >
              <Pressable
                className="col-span-4 grid grid-cols-subgrid items-center py-4 text-left"
                aria-pressed={set.id === selectedId}
                aria-label={`${t('colSet')} ${String(n)}`}
                onClick={() => {
                  onSelect(set, n)
                }}
              >
                <span className="num pl-8 text-label text-ink-3">
                  {set.kind === 'working' ? n : tShort(set.kind)}
                </span>
                {recordIds.has(set.id) ? (
                  <span className="text-label font-semibold text-accent">{t('newRecord')}</span>
                ) : (
                  <span className="num text-label text-ink-3">
                    {last ? `${weight(last.weightKg)}×${String(last.reps)}` : t('lastNone')}
                  </span>
                )}
                <span className={`num text-body ${done ? 'text-ink' : 'text-ink-2'}`}>
                  <RollingNumber value={weight(set.weightKg)} />
                </span>
                <span className={`num text-body ${done ? 'text-ink' : 'text-ink-2'}`}>
                  <RollingNumber value={String(set.reps)} />
                </span>
              </Pressable>
              <Pressable
                className="p-4"
                aria-label={done ? t('undo', { n }) : t('complete', { n })}
                aria-pressed={done}
                onClick={(event) => {
                  onToggle(set, event.currentTarget)
                }}
              >
                <Check done={done} />
              </Pressable>
            </li>
          )
        })}
      </ol>
      <Pressable
        onClick={onAddSet}
        className="self-start rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink"
      >
        {t(supersetLabel === null ? 'addSet' : 'addRound')}
      </Pressable>
    </section>
  )
}
