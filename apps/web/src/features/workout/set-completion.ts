import {
  earlierRoundToDo,
  findPersonalRecords,
  leadingWarmUps,
  loadRules,
  supersetLabels,
  totalVolumeKg,
  type Exercise,
  type WorkoutSet,
} from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { workoutSession } from '@/db/client'
import type { ActiveWorkoutState } from '@/db/workout-session'
import { celebrationsOff, celebrationTiming, chalk, plates, recordBadge } from '@/ui/celebration'

import { prepareRestCue } from './rest-cue'
import type { SetSelection } from './set-selection'
import type { SheetContent } from './workout-sheet'

// The workout's completed sets with their records, and the taps that complete a
// set or undo it.
export function useSetCompletion(
  state: ActiveWorkoutState,
  custom: Exercise[],
  { selected, choose, closeReopened }: SetSelection,
  open: (content: SheetContent) => void,
) {
  const t = useTranslations('workout')
  // The records of this workout so far, and whether completing `set` now
  // would set one.
  const rules = useMemo(() => loadRules(custom), [custom])
  const earlier = useMemo(
    () => [
      ...new Map(
        state.slots.flatMap(({ earlier }) => earlier).map((set) => [set.id, set]),
      ).values(),
    ],
    [state.slots],
  )
  const doneSets = state.slots.flatMap(({ sets }) => sets.filter((set) => set.completedAt !== null))
  const recordIds = new Set(findPersonalRecords(doneSets, earlier, rules).keys())
  const wouldBeRecord = (set: WorkoutSet) =>
    findPersonalRecords(
      [...doneSets, { ...set, completedAt: new Date().toISOString() }],
      earlier,
      rules,
    ).has(set.id)

  // Completing a set starts the rest after it (M1-06) and celebrates it at
  // the tapped button: chalk always, plates and the "New PR" tag for a record,
  // smaller plates for an exercise's last set. The rest sheet opens once the
  // celebration has played, so it does not cover it; the rest itself counts
  // from the tap. Undoing a set cancels its rest. The tap also unlocks the
  // cue's audio.
  function toggleDone(set: WorkoutSet, anchor: Element) {
    if (set.completedAt !== null) {
      choose({ slotId: set.workoutExerciseId, setId: set.id })
      void workoutSession.uncompleteSet(set.id)
      return
    }
    closeReopened()
    prepareRestCue()
    const record = wouldBeRecord(set)
    const slotSets = state.slots.find(({ sets }) => sets.some(({ id }) => id === set.id))?.sets
    const lastOfExercise =
      slotSets?.every((other) => other.id === set.id || other.completedAt !== null) ?? false
    chalk(anchor)
    if (record) {
      plates(anchor)
      recordBadge(anchor, t('newRecord'))
    } else if (lastOfExercise) {
      plates(anchor, 14, 0.85)
    }
    const waitS = celebrationsOff()
      ? 0
      : record
        ? celebrationTiming.recordS
        : celebrationTiming.chalkS
    void workoutSession.completeSet(set.id).then(({ restEndsAt }) => {
      if (restEndsAt === null) return
      setTimeout(() => {
        open({ kind: 'rest' })
      }, waitS * 1000)
    })
  }
  // A check on a set of a later round than the one in progress is most likely
  // a mis-tap that would also end the running rest, so it asks first; the set
  // the panel shows was chosen on purpose and never asks.
  function tapCheck(set: WorkoutSet, anchor: Element) {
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
      toggleDone(set, anchor)
      return
    }
    const sets = state.slots.find(({ slot }) => slot.id === set.workoutExerciseId)?.sets ?? []
    open({
      kind: 'ahead',
      setId: set.id,
      anchor,
      round,
      next: sets.findIndex(({ id }) => id === set.id) + 1 - leadingWarmUps(sets),
      superset: supersetLabels(state.slots.map(({ slot }) => slot)).has(set.workoutExerciseId),
    })
  }

  return { doneSets, volumeKg: totalVolumeKg(doneSets, rules), recordIds, toggleDone, tapCheck }
}
