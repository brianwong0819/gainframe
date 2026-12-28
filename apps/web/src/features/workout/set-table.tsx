'use client'

import {
  exerciseLogType,
  numberSets,
  type Progression,
  type WeightUnit,
  type WorkoutSet,
} from '@gainframe/shared'
import { motion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { SEPARATOR } from '@/i18n/keep-together'
import type { SlotState } from '@/db/workout-session-active'
import { Button } from '@/ui/button'
import { fade, pop } from '@/ui/motion'
import { Pressable } from '@/ui/pressable'
import { RollingNumber } from '@/ui/rolling-number'
import { UnfoldRow, UnfoldRows } from '@/ui/unfold'

import { ExerciseInfoButton } from '../exercises/exercise-info-button'
import { exerciseName } from '../exercises/library'
import { formatRepRange } from '../plans/item-edit'
import { type ExerciseInfo, formatSetWeight, isBodyweight } from './exercise-info'
import { setName, useSetText } from './set-text'

interface SetTableProps {
  state: SlotState
  exercise: ExerciseInfo
  unit: WeightUnit
  selectedId: string | null
  onSelect: (set: WorkoutSet, n: number) => void
  onToggle: (set: WorkoutSet) => void
  // The sets of this slot that set a record, tagged "New PR".
  recordIds: ReadonlySet<string>
  onAddSet: () => void
  // Adds the offered warm-up sets, and takes those not done out again.
  onAddWarmUps: () => void
  onRemoveWarmUps: () => void
  // Opens the exercise's actions: move, superset, note, remove.
  onActions: () => void
  // Opens the exercise's detail; null for an exercise that cannot be found.
  onInfo: (() => void) | null
  // The exercise's place in its superset ("A1"); null when it stands alone.
  supersetLabel: string | null
}

// Weight and reps, or load and time, take two figure columns; cardio takes
// three (time, distance, level), with narrower gaps so a 320 px screen still
// holds the check. The heads and the rows share the columns, so a wide head
// moves its figures too. The row's button spans all but the check.
const layouts = {
  2: { columns: 'grid grid-cols-[2fr_3fr_3fr_3fr_auto] gap-8', span: 'col-span-4' },
  3: {
    columns: 'grid grid-cols-[2fr_4fr_3fr_3fr_2fr_auto] gap-x-4 gap-y-8',
    span: 'col-span-5',
  },
} as const
const sharedColumns = 'col-span-full grid grid-cols-subgrid items-center'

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

// The exercise's place in its superset ("A1"), before its name.
export function SupersetTag({ label }: { label: string }) {
  return (
    <span className="num shrink-0 rounded-full bg-accent px-8 text-label font-semibold text-accent-ink">
      {label}
    </span>
  )
}

// The open exercise of the workout: its sets with last time's numbers beside them.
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
  onAddWarmUps,
  onRemoveWarmUps,
  onActions,
  onInfo,
  supersetLabel,
  recordIds,
}: SetTableProps) {
  const t = useTranslations('workout')
  const tShort = useTranslations('setKindShort')
  const locale = useLocale()
  const bodyweight = isBodyweight(exercise.equipment)
  // The records the card opened with; one added since is revealed.
  const [firstRecords] = useState(recordIds)
  const unitLabel = t(`unit.${unit}`)
  const weight = (kg: number) => formatSetWeight(kg, unit, bodyweight, t('bodyweight'))
  const text = useSetText(exercise, unit)
  const { columns, span } = text.headings.length === 3 ? layouts[3] : layouts[2]
  // The plan's rep range and the heaviest weight so far, as targets to beat.
  // A timed or cardio exercise has no rep range.
  const { slot, bestKg } = state
  const hints = [
    slot.repsMin !== null && slot.repsMax !== null && exerciseLogType(exercise) === 'weight_reps'
      ? t('target', { reps: formatRepRange({ repsMin: slot.repsMin, repsMax: slot.repsMax }) })
      : null,
    bestKg !== null && bestKg > 0 ? t('best', { weight: `${weight(bestKg)} ${unitLabel}` }) : null,
  ].filter((hint) => hint !== null)
  const previous = numberSets(state.previous)
  const warmingUp = state.sets.some((set) => set.kind === 'warmup' && set.completedAt === null)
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
      case 'easeBack': {
        const amount = (value: number) =>
          p.measure === 'weight'
            ? `${weight(value)} ${unitLabel}`
            : t('progressionReps', { reps: value })
        const values = { days: p.days, start: amount(p.start), target: amount(p.target) }
        if (p.start === p.target) {
          return p.workout === 1
            ? t('progressionBreakSame', values)
            : t('progressionBreakEnd', values)
        }
        return p.workout === 1 ? t('progressionBreak', values) : t('progressionBreakClimb', values)
      }
    }
  }

  return (
    <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
      <div className="flex items-start justify-between gap-12">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-8">
            {supersetLabel !== null && <SupersetTag label={supersetLabel} />}
            <h2 className="text-body font-semibold text-ink">{exerciseName(exercise, locale)}</h2>
            {onInfo && (
              <ExerciseInfoButton
                label={t('exerciseDetail', { name: exerciseName(exercise, locale) })}
                onClick={onInfo}
              />
            )}
          </div>
          {hints.length > 0 && <p className="text-label text-ink-3">{hints.join(SEPARATOR)}</p>}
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
          className="tap-area shrink-0 rounded-full text-ink-2"
        >
          <svg viewBox="0 0 24 24" aria-hidden className="size-20 fill-current">
            <circle cx="5" cy="12" r="1.75" />
            <circle cx="12" cy="12" r="1.75" />
            <circle cx="19" cy="12" r="1.75" />
          </svg>
        </Pressable>
      </div>
      <div className={columns}>
        <div
          className={`${sharedColumns} text-label whitespace-nowrap text-ink-3`}
          aria-hidden
          data-opens
        >
          <span className="pl-8">{t('colSet')}</span>
          <span>{t('colLast')}</span>
          {text.headings.map((heading) => (
            <span key={heading}>{heading}</span>
          ))}
          <span className="box-content w-40 px-4" />
        </div>
        <ol className={sharedColumns} data-opens>
          <UnfoldRows>
            {numberSets(state.sets).map((row) => {
              const { set, warmUp, n } = row
              const last = previous.find((other) => other.warmUp === warmUp && other.n === n)?.set
              const done = set.completedAt !== null
              const cells = text.cells(set)
              return (
                <UnfoldRow key={set.id} className={sharedColumns}>
                  <div
                    data-selected-set={set.id === selectedId ? '' : undefined}
                    className={`${sharedColumns} fade-colors rounded-ctl ${set.id === selectedId ? 'bg-accent-wash' : ''}`}
                  >
                    <Pressable
                      className={`${span} grid grid-cols-subgrid items-center self-stretch py-4 text-left`}
                      aria-pressed={set.id === selectedId}
                      aria-label={setName(row, t)}
                      onClick={() => {
                        onSelect(set, n)
                      }}
                    >
                      <span className="num pl-8 text-label text-ink-3">
                        {set.kind === 'working' ? n : tShort(set.kind)}
                      </span>
                      {recordIds.has(set.id) ? (
                        <span
                          className={`text-label font-semibold text-accent ${firstRecords.has(set.id) ? '' : 'animate-reveal'}`}
                        >
                          {t('newRecord')}
                        </span>
                      ) : (
                        <span className="num text-label text-ink-3">
                          {last ? text.compact(last) : t('lastNone')}
                        </span>
                      )}
                      {text.headings.map((heading, column) => (
                        <span
                          key={heading}
                          className={`num text-body ${done ? 'text-ink' : 'text-ink-2'}`}
                        >
                          <RollingNumber value={cells[column] ?? ''} />
                        </span>
                      ))}
                    </Pressable>
                    <Pressable
                      className="p-4"
                      aria-label={
                        warmUp
                          ? t(done ? 'undoWarmUp' : 'completeWarmUp', { n })
                          : t(done ? 'undo' : 'complete', { n })
                      }
                      aria-pressed={done}
                      onClick={() => {
                        onToggle(set)
                      }}
                    >
                      <Check done={done} />
                    </Pressable>
                  </div>
                </UnfoldRow>
              )
            })}
          </UnfoldRows>
        </ol>
      </div>
      <div className="flex flex-wrap gap-8" data-opens>
        <Button kind="second" size="small" onClick={onAddSet}>
          {t(supersetLabel === null ? 'addSet' : 'addRound')}
        </Button>
        {(warmingUp || state.warmUps.length > 0) && (
          <Button kind="second" size="small" onClick={warmingUp ? onRemoveWarmUps : onAddWarmUps}>
            {warmingUp ? t('removeWarmUps') : t('addWarmUps', { count: state.warmUps.length })}
          </Button>
        )}
      </div>
    </section>
  )
}
