import {
  earlierRoundToDo,
  leadingWarmUps,
  loadRules,
  recordBook,
  supersetLabels,
  totalVolumeKg,
  type Exercise,
  type WorkoutSet,
} from '@gainframe/shared'
import { useReducedMotion } from 'motion/react'
import { useMemo } from 'react'

import { workoutSession } from '@/db/client'
import type { ActiveWorkoutState } from '@/db/workout-session-active'

import { prepareRestCue } from './rest-cue'
import type { SetSelection } from './set-selection'
import type { SheetContent } from './workout-sheet'

// The rest sheet opens this long after the tap, so the check is seen turning
// first (docs/design/workout.md, "What a finished set or workout shows").
const REST_SHEET_DELAY_MS = 500

// The workout's completed sets with their records, and the taps that complete a
// set or undo it.
export function useSetCompletion(
  state: ActiveWorkoutState,
  custom: Exercise[],
  { selected, choose, closeReopened }: SetSelection,
  open: (content: SheetContent) => void,
) {
  const reduced = useReducedMotion() === true
  // The records of this workout so far.
  const rules = useMemo(() => loadRules(custom), [custom])
  const book = useMemo(() => {
    const records = recordBook(rules)
    records.add(state.earlier)
    return records
  }, [rules, state.earlier])
  const doneSets = state.slots.flatMap(({ sets }) => sets.filter((set) => set.completedAt !== null))
  const recordIds = new Set(book.check(doneSets).keys())

  // Completing a set starts the rest after it (M1-06); the rest counts from the
  // tap. Undoing a set cancels its rest. The tap also unlocks the cue's audio.
  function toggleDone(set: WorkoutSet) {
    if (set.completedAt !== null) {
      choose({ slotId: set.workoutExerciseId, setId: set.id })
      void workoutSession.uncompleteSet(set.id)
      return
    }
    closeReopened()
    prepareRestCue()
    void workoutSession.completeSet(set.id).then(({ restEndsAt }) => {
      if (restEndsAt === null) return
      setTimeout(
        () => {
          open({ kind: 'rest' })
        },
        reduced ? 0 : REST_SHEET_DELAY_MS,
      )
    })
  }
  // A check on a set of a later round than the one in progress is most likely
  // a mis-tap that would also end the running rest, so it asks first; the set
  // the panel shows was chosen on purpose and never asks.
  function tapCheck(set: WorkoutSet) {
    const round =
      set.completedAt !== null || set.id === selected?.set.id
        ? null
        : earlierRoundToDo(
            state.slots.map(({ slot }) => slot),
            state.slots.flatMap(({ sets }) => sets),
            set.workoutExerciseId,
            set.position,
          )
    if (round === null) {
      toggleDone(set)
      return
    }
    const sets = state.slots.find(({ slot }) => slot.id === set.workoutExerciseId)?.sets ?? []
    open({
      kind: 'ahead',
      setId: set.id,
      round,
      next: sets.findIndex(({ id }) => id === set.id) + 1 - leadingWarmUps(sets),
      superset: supersetLabels(state.slots.map(({ slot }) => slot)).has(set.workoutExerciseId),
    })
  }

  return { doneSets, volumeKg: totalVolumeKg(doneSets, rules), recordIds, toggleDone, tapCheck }
}
