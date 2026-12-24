'use client'

import { type Exercise, exerciseLogType, numberSets } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { db, repositories, weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { WorkoutSummaryDetail } from '@/db/workout-summary'
import { ConfirmButton } from '@/ui/confirm-button'
import { Sheet } from '@/ui/sheet'
import { SwipeRow } from '@/ui/swipe-row'
import { useOpenPage } from '@/ui/use-open-page'

import { exerciseName } from '../exercises/library'
import { findExercise } from '../workout/exercise-info'
import { SetDetails } from '../workout/set-details'
import { SetFields } from '../workout/set-fields'
import { WorkoutSummaryView } from '../workout/workout-summary'

// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()
const loadWeightUnits = () => weightUnits.all()

interface Editing {
  setId: string
  n: number
}

// A finished workout from history: its summary with every set listed. A tap
// on a set opens it in a sheet (weight, reps, kind, RPE, delete); a swipe to
// the left deletes it. Figures and records follow every change, because the
// summary is a live query. Deleting the workout asks for a second tap.
export function PastWorkout({ state }: { state: WorkoutSummaryDetail }) {
  const t = useTranslations('history')
  const tWorkout = useTranslations('workout')
  const tKind = useTranslations('setKindShort')
  const locale = useLocale()
  const openPage = useOpenPage()
  const custom = useLiveQuery(allCustomExercises) ?? []
  const units = useLiveQuery(loadWeightUnits)
  const [swipedId, setSwipedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const sets = state.summary.exercises.flatMap((exercise) => exercise.sets)
  // The sheet keeps its last set while it slides away; a deleted set closes it.
  const editedSet = sets.find(({ id }) => id === editing?.setId)
  const shown = sheetOpen && editedSet !== undefined
  const close = () => {
    setSheetOpen(false)
  }

  return (
    <>
      <WorkoutSummaryView
        state={state}
        setList={({ sets: done }, setText) => (
          <ol className="flex flex-col gap-4">
            {numberSets(done).map(({ set, n }) => (
              <li key={set.id}>
                <SwipeRow
                  open={swipedId === set.id}
                  onOpenChange={(open) => {
                    setSwipedId(open ? set.id : null)
                  }}
                  actionLabel={t('swipeDelete')}
                  onAction={() => {
                    setSwipedId(null)
                    void repositories.workoutSets.remove(set.id)
                  }}
                >
                  <SetRow
                    n={n}
                    text={setText(set)}
                    kind={set.kind === 'working' ? null : tKind(set.kind)}
                    label={t(set.kind === 'warmup' ? 'editWarmUp' : 'editSet', {
                      n,
                      set: setText(set),
                    })}
                    onEdit={() => {
                      setSwipedId(null)
                      setEditing({ setId: set.id, n })
                      setSheetOpen(true)
                    }}
                  />
                </SwipeRow>
              </li>
            ))}
          </ol>
        )}
      >
        <ConfirmButton
          label={t('deleteWorkout')}
          confirmLabel={t('deleteWorkoutConfirm', { sets: state.summary.setsDone })}
          onConfirm={() => {
            void repositories.workouts.remove(state.workout.id).then(() => {
              openPage('/workout/history')
            })
          }}
        />
      </WorkoutSummaryView>
      <Sheet
        open={shown}
        onClose={close}
        closeLabel={tWorkout('close')}
        title={
          editedSet && editing
            ? t(editedSet.kind === 'warmup' ? 'warmUpTitle' : 'setTitle', {
                n: editing.n,
                name: exerciseName(findExercise(editedSet.exerciseId, custom), locale),
              })
            : ''
        }
      >
        {editedSet && editing && (
          <div className="flex flex-col gap-20">
            <SetFields
              set={editedSet}
              n={editing.n}
              exerciseId={editedSet.exerciseId}
              exercise={findExercise(editedSet.exerciseId, custom)}
              unit={units?.get(editedSet.exerciseId) ?? 'kg'}
            />
            <SetDetails
              set={editedSet}
              n={editing.n}
              cardio={exerciseLogType(findExercise(editedSet.exerciseId, custom)) === 'cardio'}
              onDeleted={close}
            />
          </div>
        )}
      </Sheet>
    </>
  )
}

function SetRow({
  n,
  text,
  kind,
  label,
  onEdit,
}: {
  n: number
  text: string
  kind: string | null
  label: string
  onEdit: () => void
}) {
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={label}
      className="grid w-full grid-cols-[auto_1fr_auto] items-center gap-12 rounded-ctl bg-sunk px-12 py-12 text-left"
    >
      <span className="num text-label text-ink-3">{n}</span>
      <span className="num text-body text-ink">{text}</span>
      <span className="text-label text-ink-3">{kind}</span>
    </button>
  )
}
