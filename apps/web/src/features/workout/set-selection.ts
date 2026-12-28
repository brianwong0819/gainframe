import {
  itemsInProgress,
  numberSets,
  setOrder,
  supersetBlocks,
  supersetMembers,
  type WorkoutExercise,
} from '@gainframe/shared'
import { useRef, useState } from 'react'

import type { ActiveWorkoutState } from '@/db/workout-session-active'

// The workout's sets in the order they are done in (supersets alternate, M1-07).
function setsInOrder(state: ActiveWorkoutState) {
  return setOrder(
    state.slots.map(({ slot, sets }) => ({
      slot,
      sets: numberSets(sets).map((row) => ({
        ...row,
        kind: row.set.kind,
        exerciseId: slot.exerciseId,
        slotId: slot.id,
      })),
    })),
  )
}

// The exercise being done, with the rest of its superset.
const slotsInProgress = (state: ActiveWorkoutState) =>
  itemsInProgress(
    state.slots.map(({ slot }) => slot),
    state.slots.flatMap(({ sets }) => sets),
  )

// What the user turned to: an exercise, and its set for the panel.
interface Chosen {
  slotId: string
  setId: string | null
}

const holds = (state: ActiveWorkoutState, { slotId, setId }: Chosen) =>
  state.slots.some(
    ({ slot, sets }) =>
      slot.id === slotId && (setId === null || sets.some(({ id }) => id === setId)),
  )

// The set the panel edits: the chosen one while it is still there and not done,
// else the next one of the chosen exercise, else of the exercise being done, so
// an exercise started out of order is finished first (M1-22), else the first set
// not done yet.
export function selectedSet(state: ActiveWorkoutState, chosen: Chosen | null) {
  const toDo = setsInOrder(state).filter(({ set }) => set.completedAt === null)
  const nextOf = (slots: readonly WorkoutExercise[]) =>
    toDo.find(({ slotId }) => slots.some(({ id }) => id === slotId))
  const chosenSlots = supersetMembers(
    state.slots.map(({ slot }) => slot),
    chosen?.slotId ?? '',
  )
  return (
    toDo.find(({ set }) => set.id === chosen?.setId) ??
    nextOf(chosenSlots) ??
    nextOf(slotsInProgress(state)) ??
    toDo[0]
  )
}

// Which set the panel edits and which exercise is open, and the ways to turn to
// another one.
export function useSetSelection(state: ActiveWorkoutState) {
  const [chosen, setChosen] = useState<Chosen | null>(null)
  // A choice just stored that `state` has not caught up with. Turning to it at
  // once would show the exercise's first set for a frame (M7-73).
  const [awaited, setAwaited] = useState<Chosen | null>(null)
  if (awaited !== null && holds(state, awaited)) {
    setChosen(awaited)
    setAwaited(null)
  }
  const choices = useRef(0)
  // An exercise with nothing left to do, opened to correct it.
  const [reopenedId, setReopenedId] = useState<string | null>(null)
  const selected = selectedSet(state, chosen)
  const blocks = supersetBlocks(state.slots.map(({ slot }) => slot))
  // The one exercise or superset shown in full (M1-22): the reopened one, else
  // the selected set's, else, with every set done, the last one trained.
  const blockOf = (slotId: string | undefined) =>
    blocks.find(({ items }) => items.some(({ id }) => id === slotId))
  const openBlock =
    blockOf(reopenedId ?? undefined) ??
    blockOf(selected?.slotId) ??
    blockOf(slotsInProgress(state)[0]?.id) ??
    blocks[0]
  const openId = openBlock?.items[0]?.id ?? null

  function choose(next: Chosen | null) {
    choices.current += 1
    setChosen(next)
    setAwaited(null)
  }
  // Turns to a set once it is stored, unless the user has turned to another
  // one since the tap that asked for it (L-109).
  function chooseStored(stored: Promise<Chosen | null>) {
    choices.current += 1
    const choice = choices.current
    void stored.then((next) => {
      if (next !== null && choice === choices.current) setAwaited(next)
    })
  }

  // Opens an exercise on its next set, or a finished one to correct it. A
  // superset opens whole, on the next set of its round.
  function openExercise(slotId: string) {
    const members = blockOf(slotId)?.items.map(({ id }) => id) ?? []
    const next = setsInOrder(state).find(
      ({ set, slotId: id }) => set.completedAt === null && members.includes(id),
    )
    choose(next ? { slotId, setId: next.set.id } : chosen)
    setReopenedId(next ? null : slotId)
  }

  return {
    selected,
    blocks,
    openBlock,
    openId,
    choose,
    chooseStored,
    openExercise,
    closeReopened: () => {
      setReopenedId(null)
    },
  }
}

export type SetSelection = ReturnType<typeof useSetSelection>
