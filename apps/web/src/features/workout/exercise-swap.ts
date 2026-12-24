import { useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { workoutSession } from '@/db/client'
import type { ActiveWorkoutState } from '@/db/workout-session-active'
import type { ExerciseSwap } from '@/db/workout-session-swap'

import type { SetSelection } from './set-selection'

// Swapping an exercise for another one, and the toast that offers it back.
export function useExerciseSwap(
  state: ActiveWorkoutState,
  { selected, chooseStored }: SetSelection,
  nameOf: (exerciseId: string) => string,
) {
  const t = useTranslations('workout')
  const [swap, setSwap] = useState<ExerciseSwap | null>(null)
  const dismissSwap = useCallback(() => {
    setSwap(null)
  }, [])

  function swapTo(slotId: string, exerciseId: string) {
    const selectedSlot = selected?.slotId
    const swapping = workoutSession.swapExercise(slotId, exerciseId)
    // The panel stays with the place it was at.
    if (selectedSlot === slotId) {
      chooseStored(swapping.then((made) => ({ slotId: made.newSlotId, setId: made.firstSetId })))
    }
    void swapping.then(setSwap)
  }
  function undoSwap() {
    if (swap !== null) {
      const undoing = workoutSession.undoSwap(swap)
      if (selected?.slotId === swap.newSlotId) {
        chooseStored(undoing.then((slotId) => (slotId === null ? null : { slotId, setId: null })))
      }
    }
    dismissSwap()
  }
  // Undo is offered until a set of the new exercise is done.
  const swapped = state.slots.find(({ slot }) => slot.id === swap?.newSlotId)
  const swapToast =
    swap !== null && swapped?.sets.every(({ completedAt }) => completedAt === null) === true
      ? { id: swap.newSlotId, message: t('swapped', { name: nameOf(swapped.slot.exerciseId) }) }
      : null

  return { swapTo, undoSwap, dismissSwap, swapToast }
}
