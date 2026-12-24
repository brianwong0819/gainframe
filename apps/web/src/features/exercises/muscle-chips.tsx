'use client'

import { type MuscleGroup, muscleGroupSchema } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { Pressable } from '@/ui/pressable'

const chipClass =
  'shrink-0 rounded-full border border-line px-16 py-8 text-label text-ink-2 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg'

// The muscle filter of the library page and the exercise picker: one row of
// chips that scrolls sideways, "all" first. With `done`, a "Done" chip leads it.
export function MuscleChips({
  muscle,
  onMuscle,
  done,
}: {
  muscle: MuscleGroup | null
  onMuscle: (muscle: MuscleGroup | null) => void
  done?: { on: boolean; onToggle: () => void } | undefined
}) {
  const t = useTranslations('exercises')
  const tMuscle = useTranslations('muscle')
  return (
    <div role="group" aria-label={t('filterLabel')} className="flex gap-8 overflow-x-auto">
      {done && (
        <Pressable aria-pressed={done.on} onClick={done.onToggle} className={chipClass}>
          {t('done')}
        </Pressable>
      )}
      {[null, ...muscleGroupSchema.options].map((option) => (
        <Pressable
          key={option ?? 'all'}
          aria-pressed={option === muscle}
          onClick={() => {
            onMuscle(option)
          }}
          className={chipClass}
        >
          {option === null ? t('all') : tMuscle(option)}
        </Pressable>
      ))}
    </div>
  )
}
