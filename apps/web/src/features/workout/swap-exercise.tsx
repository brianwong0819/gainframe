'use client'

import { type WeightUnit, type WorkoutSet, withoutWarmUps } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import type { SwapOption } from '@/db/workout-session-swap'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'

import { exerciseName } from '../exercises/library'
import { setTextFor } from './set-text'

// "Swap exercise" at the top of an exercise's sheet (M9-08): the exercises that
// fit its place, each with its equipment and the last set logged, and the
// library for any other. A tap swaps at once; the toast offers Undo.
export function SwapExercise({
  name,
  sets,
  options,
  unitOf,
  onPick,
  onBrowse,
}: {
  name: string
  sets: readonly WorkoutSet[]
  options: readonly SwapOption[]
  unitOf: (exerciseId: string) => WeightUnit
  onPick: (exerciseId: string) => void
  onBrowse: () => void
}) {
  const t = useTranslations('workout')
  const tEquipment = useTranslations('equipment')
  const locale = useLocale()
  const done = sets.filter(({ completedAt }) => completedAt !== null).length
  // The new exercise takes the sets to do without the warm-ups, at least one.
  const toDo = sets.filter(({ completedAt }) => completedAt === null)
  const left = Math.max(1, withoutWarmUps(toDo).length)

  return (
    <section className="flex flex-col gap-8">
      <h3 className="text-body font-semibold">{t('swap')}</h3>
      <p className="text-label text-ink-2">
        {done > 0 ? t('swapHintDone', { done, name, left }) : t('swapHint')}
      </p>
      <ul className="rounded-group bg-sunk px-16">
        {options.map(({ exercise, last }) => (
          <li key={exercise.id} className="border-b border-line">
            <Pressable
              className="flex w-full flex-col py-12 text-left"
              onClick={() => {
                onPick(exercise.id)
              }}
            >
              <span className="text-body text-ink">{exerciseName(exercise, locale)}</span>
              <span className="num text-label text-ink-2">
                {tEquipment(exercise.equipment)} ·{' '}
                {last === null
                  ? t('swapNew')
                  : t('swapLast', { set: setTextFor(exercise, unitOf(exercise.id), t).full(last) })}
              </span>
            </Pressable>
          </li>
        ))}
        <li>
          <Pressable
            className="flex w-full items-center justify-between gap-12 py-12 text-left text-body text-ink-2"
            onClick={onBrowse}
          >
            {t('swapBrowse')}
            <Chevron direction="right" />
          </Pressable>
        </li>
      </ul>
    </section>
  )
}
