'use client'

import type { WorkoutExercise } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useCallback, useRef, useState } from 'react'

import { workoutSession } from '@/db/client'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { Toast } from '@/ui/toast'

import { findLibraryEntry } from '../exercises/library'
import { ReplacementPicker } from '../workout/replacement-picker'
import { useWorkoutExercises } from '../workout/workout-exercises'

// On an exercise's card in a past workout: its sets belong to another one.
export function ChangeExerciseButton({ name, onChange }: { name: string; onChange: () => void }) {
  const t = useTranslations('history')
  return (
    <Pressable
      onClick={onChange}
      aria-label={t('changeExercise', { name })}
      className="tap-area shrink-0 rounded-full text-ink-3"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-20 fill-none stroke-current"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 9h15l-4-4M20 15H5l4 4" />
      </svg>
    </Pressable>
  )
}

interface Changing {
  slot: WorkoutExercise
  sets: number
}

/**
 * The sheet that picks the exercise the sets of `changing` belong to, and the
 * toast that puts a change back. A tap changes it at once.
 */
export function ChangeExercise({
  changing,
  open,
  onClose,
}: {
  // Kept while the sheet closes, so its content does not vanish first.
  changing: Changing | null
  open: boolean
  onClose: () => void
}) {
  const t = useTranslations('history')
  const tWorkout = useTranslations('workout')
  const { custom, nameOf } = useWorkoutExercises()
  const [changed, setChanged] = useState<{ slotId: string; from: string; to: string } | null>(null)
  // The sheet's rows still take taps while it slides away: each opening, which
  // has a `changing` of its own, picks once.
  const picked = useRef<Changing | null>(null)
  const dismiss = useCallback(() => {
    setChanged(null)
  }, [])
  const from = changing ? findLibraryEntry(changing.slot.exerciseId, custom) : undefined

  return (
    <>
      <Sheet
        open={open && from !== undefined}
        onClose={onClose}
        closeLabel={tWorkout('close')}
        title={t('changeExerciseTitle')}
        fullHeight
      >
        {changing && from && (
          <ReplacementPicker
            key={changing.slot.id}
            from={from}
            hint={t('changeExerciseHint', {
              sets: changing.sets,
              name: nameOf(changing.slot.exerciseId),
            })}
            onPick={({ id }) => {
              if (picked.current === changing) return
              picked.current = changing
              const { id: slotId, exerciseId } = changing.slot
              onClose()
              void workoutSession.changeExercise(slotId, id).then(() => {
                setChanged({ slotId, from: exerciseId, to: id })
              })
            }}
          />
        )}
      </Sheet>
      <Toast
        toast={
          changed && {
            id: `${changed.slotId} ${changed.to}`,
            message: tWorkout('swapped', { name: nameOf(changed.to) }),
          }
        }
        actionLabel={tWorkout('swapUndo')}
        onAction={() => {
          if (changed) void workoutSession.changeExercise(changed.slotId, changed.from)
          dismiss()
        }}
        onDone={dismiss}
      />
    </>
  )
}
