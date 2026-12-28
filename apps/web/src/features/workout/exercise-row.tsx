'use client'

import type { WeightUnit, WorkoutSet } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { Pressable } from '@/ui/pressable'
import { Tag } from '@/ui/tag'

import { exerciseName } from '../exercises/library'
import { asksWeight, type ExerciseInfo } from './exercise-info'
import { useSetText } from './set-text'

// An exercise of the workout that is not open: its name, the set to do next
// (once it is finished, the record or else the last one) and the sets done. The name stands where
// the open card (`SetTable`) has it, so it does not move when a tap opens it.
export function ExerciseRow({
  sets,
  previous,
  exercise,
  unit,
  supersetLabel,
  current,
  record,
  onOpen,
}: {
  sets: readonly WorkoutSet[]
  // Its sets of last time, empty the first time.
  previous: readonly WorkoutSet[]
  exercise: ExerciseInfo
  unit: WeightUnit
  // The exercise's place in its superset ("A1"); null when it stands alone.
  supersetLabel: string | null
  // Whether the set panel is on this exercise, while a finished one is open.
  current: boolean
  // Its set that is a new record.
  record: WorkoutSet | undefined
  onOpen: () => void
}) {
  const t = useTranslations('workout')
  const locale = useLocale()
  const text = useSetText(exercise, unit)
  const working = sets.filter(({ kind }) => kind !== 'warmup')
  const shown = working.find(({ completedAt }) => completedAt === null) ?? record ?? working.at(-1)
  const done = sets.filter(({ completedAt }) => completedAt !== null).length
  const finished = sets.length > 0 && done === sets.length
  return (
    <section className="rounded-group bg-surface">
      <h2>
        <Pressable
          onClick={onOpen}
          aria-expanded={false}
          className="flex w-full items-center justify-between gap-12 p-16 text-left"
        >
          <span className="flex min-w-0 flex-col gap-4">
            <span className="flex items-center gap-8">
              {supersetLabel !== null && <Tag>{supersetLabel}</Tag>}
              <span className={`text-body font-semibold ${finished ? 'text-ink-2' : 'text-ink'}`}>
                {exerciseName(exercise, locale)}
              </span>
            </span>
            {shown && (
              <span className="num text-label text-ink-3">
                {asksWeight(exercise, shown, { sets, previous })
                  ? t('firstTime', { reps: shown.reps })
                  : text.full(shown)}
              </span>
            )}
          </span>
          <span
            className={`num flex shrink-0 items-center gap-4 text-label ${
              finished || current ? 'text-accent' : 'text-ink-2'
            }`}
          >
            {record !== undefined && <Tag>{t('newRecord')}</Tag>}
            {finished && (
              <svg
                viewBox="0 0 24 24"
                aria-hidden
                className="size-20 fill-none stroke-current"
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 12.5l4 4L18 8" />
              </svg>
            )}
            {t('setsDone', { done, total: sets.length })}
          </span>
        </Pressable>
      </h2>
    </section>
  )
}
