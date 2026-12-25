'use client'

import type { WorkoutSet } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useMemo, useState } from 'react'

import { db, workoutSession } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { WorkoutSummaryDetail } from '@/db/workout-summary'
import type { OfferedSet } from '@/db/workout-session-past'
import { Button } from '@/ui/button'
import { Group } from '@/ui/group'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

import { findExercise } from '../workout/exercise-info'
import { ExercisePicker } from '../workout/exercise-picker'
import { SetFields } from '../workout/set-fields'
import { setTextFor } from '../workout/set-text'
import { useWorkoutExercises } from '../workout/workout-exercises'

// `set` is the offered row as it was made. The list of sets follows the database
// a moment later, and the sheet would close and open again between two sets.
type Adding =
  { kind: 'exercise' } | { kind: 'set'; offered: OfferedSet; set: WorkoutSet | undefined }

export interface PastAdditions {
  adding: Adding | null
  // Whether the sheet shows `adding`, which it keeps while it slides away.
  open: boolean
  // A write that ends in an offer is under way: the buttons take no second tap.
  busy: boolean
  pickExercise: () => void
  addSet: (slotId: string) => void
  addExercise: (exerciseId: string) => void
  log: (set: WorkoutSet, another: boolean) => void
  close: () => void
}

/** What is being added to a finished workout: nothing counts until it is logged. */
export function usePastAdditions(workoutId: string): PastAdditions {
  const [adding, setAdding] = useState<Adding | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  function show(offer: () => Promise<OfferedSet>) {
    if (busy) return
    setBusy(true)
    void offer()
      .then(async (offered) => {
        setAdding({ kind: 'set', offered, set: await db.workoutSets.get(offered.setId) })
        setOpen(true)
      })
      .finally(() => {
        setBusy(false)
      })
  }

  return {
    adding,
    open,
    busy,
    pickExercise: () => {
      setAdding({ kind: 'exercise' })
      setOpen(true)
    },
    addSet: (slotId) => {
      show(() => workoutSession.offerSet(slotId))
    },
    addExercise: (exerciseId) => {
      show(() => workoutSession.offerExercise(workoutId, exerciseId))
    },
    log: (set, another) => {
      if (another) {
        show(async () => {
          await workoutSession.logSet(set.id)
          return workoutSession.offerSet(set.workoutExerciseId)
        })
      } else {
        void workoutSession.logSet(set.id)
        setOpen(false)
      }
    },
    close: () => {
      setOpen(false)
      if (adding?.kind === 'set') void workoutSession.withdrawSet(adding.offered)
    },
  }
}

/**
 * Below a past workout's exercises: those it planned with no set logged, each
 * with a button to log one, and the button to add an exercise. The sheet behind
 * them picks the exercise, then shows its set, prefilled from last time, to log.
 */
export function PastAdditionsSection({
  state,
  additions,
}: {
  state: WorkoutSummaryDetail
  additions: PastAdditions
}) {
  const t = useTranslations('history')
  const tWorkout = useTranslations('workout')
  const { custom, nameOf, unitOf } = useWorkoutExercises()
  const { adding, busy } = additions
  const workoutId = state.workout.id
  const loadSets = useMemo(
    () => () => db.workoutSets.where('workoutId').equals(workoutId).toArray(),
    [workoutId],
  )
  const sets = (useLiveQuery(loadSets) ?? []).filter(({ deletedAt }) => deletedAt === null)
  const offered = adding?.kind === 'set' ? adding.offered : null
  const set =
    sets.find(({ id }) => id === offered?.setId) ??
    (adding?.kind === 'set' ? adding.set : undefined)
  const skipped = state.summary.exercises.filter(
    ({ slot, setsDone }) =>
      setsDone === 0 &&
      slot.id !== offered?.madeSlotId &&
      sets.some(
        ({ workoutExerciseId, kind }) => workoutExerciseId === slot.id && kind !== 'warmup',
      ),
  )
  const n =
    1 +
    sets.filter(
      ({ id, workoutExerciseId, kind, completedAt }) =>
        id !== set?.id &&
        workoutExerciseId === set?.workoutExerciseId &&
        kind !== 'warmup' &&
        completedAt !== null,
    ).length

  return (
    <>
      {skipped.length > 0 && (
        <Group heading={t('notLogged')}>
          <ul className="rounded-group bg-surface px-16">
            {skipped.map(({ slot }) => (
              <li
                key={slot.id}
                className="flex items-center justify-between gap-12 border-t border-line py-8 first:border-t-0"
              >
                <span className="text-body text-ink">{nameOf(slot.exerciseId)}</span>
                <AddSetButton
                  name={nameOf(slot.exerciseId)}
                  busy={busy}
                  onAdd={() => {
                    additions.addSet(slot.id)
                  }}
                />
              </li>
            ))}
          </ul>
        </Group>
      )}
      <Button kind="quiet" size="small" busy={busy} onClick={additions.pickExercise}>
        {tWorkout('addExercise')}
      </Button>
      <Sheet
        open={additions.open && (adding?.kind === 'exercise' || set !== undefined)}
        onClose={additions.close}
        closeLabel={tWorkout('close')}
        title={
          adding?.kind === 'exercise'
            ? tWorkout('pickerTitle')
            : set === undefined
              ? ''
              : t('setTitle', { n, name: nameOf(set.exerciseId) })
        }
        fullHeight={adding?.kind === 'exercise'}
      >
        {adding?.kind === 'exercise' && (
          <ExercisePicker
            taken={new Set(state.summary.exercises.map(({ slot }) => slot.exerciseId))}
            onPick={({ id }) => {
              additions.addExercise(id)
            }}
            onCreated={({ id }) => {
              additions.addExercise(id)
            }}
          />
        )}
        {set && (
          <div className="flex flex-col gap-20">
            <SetFields
              set={set}
              n={n}
              exerciseId={set.exerciseId}
              exercise={findExercise(set.exerciseId, custom)}
              unit={unitOf(set.exerciseId)}
            />
            <div className="flex flex-col gap-8">
              <Button
                kind="main"
                busy={busy}
                onClick={() => {
                  additions.log(set, false)
                }}
              >
                {t('logSet')}
                <span className="num">
                  {' · '}
                  {setTextFor(
                    findExercise(set.exerciseId, custom),
                    unitOf(set.exerciseId),
                    tWorkout,
                  ).full(set)}
                </span>
              </Button>
              <Button
                kind="second"
                busy={busy}
                onClick={() => {
                  additions.log(set, true)
                }}
              >
                {t('logSetAndNext')}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </>
  )
}

/** Adds a set to an exercise; stands as the last of its set buttons. */
export function AddSetButton({
  name,
  busy,
  onAdd,
}: {
  name: string
  busy: boolean
  onAdd: () => void
}) {
  const t = useTranslations('history')
  return (
    <Pressable
      disabled={busy}
      onClick={onAdd}
      aria-label={t('addSetTo', { name })}
      className="shrink-0 rounded-ctl bg-sunk p-12 text-ink-2"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-20 fill-none stroke-current"
        strokeWidth={1.75}
        strokeLinecap="round"
      >
        <path d="M6 12h12M12 6v12" />
      </svg>
    </Pressable>
  )
}
