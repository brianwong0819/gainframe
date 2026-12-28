'use client'

import { type Exercise, exerciseLogType, numberSets, type WorkoutExercise } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { db, repositories, weightUnits } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import type { WorkoutSummaryDetail } from '@/db/workout-summary'
import { ConfirmButton } from '@/ui/confirm-button'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { useOpenPage } from '@/ui/use-open-page'

import { exerciseName } from '../exercises/library'
import { findExercise } from '../workout/exercise-info'
import { SetDetails } from '../workout/set-details'
import { SetFields } from '../workout/set-fields'
import { WorkoutSummaryView } from '../workout/workout-summary'
import { ChangeExercise, ChangeExerciseButton } from './change-exercise'
import { AddSetButton, PastAdditionsSection, usePastAdditions } from './past-additions'

// Custom exercises including deleted ones, so names never go missing.
const allCustomExercises = (): Promise<Exercise[]> => db.exercises.toArray()
const loadWeightUnits = () => weightUnits.all()

interface Editing {
  setId: string
  n: number
}

// A finished workout from history: its summary with every set as a button, side
// by side. A tap opens the set in a sheet (weight, reps, kind, RPE, delete). A
// set or exercise that was forgotten is added (`PastAdditionsSection`), and sets
// logged under the wrong exercise change it (`ChangeExercise`). Figures
// and records follow every change, because the summary is a live query. Deleting
// the workout asks for a second tap.
export function PastWorkout({ state }: { state: WorkoutSummaryDetail }) {
  const t = useTranslations('history')
  const tWorkout = useTranslations('workout')
  const tKind = useTranslations('setKindShort')
  const locale = useLocale()
  const openPage = useOpenPage()
  const custom = useLiveQuery(allCustomExercises) ?? []
  const units = useLiveQuery(loadWeightUnits)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [changing, setChanging] = useState<{ slot: WorkoutExercise; sets: number } | null>(null)
  const [changeOpen, setChangeOpen] = useState(false)
  const additions = usePastAdditions(state.workout.id)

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
        action={({ slot, sets: done }) => (
          <ChangeExerciseButton
            name={exerciseName(findExercise(slot.exerciseId, custom), locale)}
            onChange={() => {
              setChanging({ slot, sets: done.length })
              setChangeOpen(true)
            }}
          />
        )}
        setList={({ slot, sets: done, topSet }, setText) => {
          // The unit is on the top set above, so a set reads "80×5"; the other
          // log types need theirs, as does an exercise without a top set.
          const logType = exerciseLogType(findExercise(slot.exerciseId, custom))
          const short = logType === 'weight_reps' && topSet !== null
          return (
            <ol className="flex flex-wrap gap-8">
              {numberSets(done).map(({ set, n }) => (
                <li key={set.id}>
                  <SetButton
                    n={n}
                    text={short ? setText.compact(set) : setText.full(set)}
                    kind={set.kind === 'working' ? null : tKind(set.kind)}
                    label={t(set.kind === 'warmup' ? 'editWarmUp' : 'editSet', {
                      n,
                      set: setText.full(set),
                    })}
                    onEdit={() => {
                      setEditing({ setId: set.id, n })
                      setSheetOpen(true)
                    }}
                  />
                </li>
              ))}
              <li>
                <AddSetButton
                  name={exerciseName(findExercise(slot.exerciseId, custom), locale)}
                  busy={additions.busy}
                  onAdd={() => {
                    additions.addSet(slot.id)
                  }}
                />
              </li>
            </ol>
          )
        }}
      >
        <PastAdditionsSection state={state} additions={additions} />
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
      <ChangeExercise
        changing={changing}
        open={changeOpen}
        onClose={() => {
          setChangeOpen(false)
        }}
      />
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

// Narrow enough for three sets and the button that adds one to share a row on an iPhone.
function SetButton({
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
    <Pressable
      onClick={onEdit}
      aria-label={label}
      className="flex items-center gap-8 rounded-ctl bg-sunk px-8 py-12"
    >
      <span className="num text-label text-ink-3">{n}</span>
      <span className="num text-body text-ink">{text}</span>
      {kind !== null && <span className="text-label text-ink-3">{kind}</span>}
    </Pressable>
  )
}
