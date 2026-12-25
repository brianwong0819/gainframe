'use client'

import type { Exercise } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { customExercises } from '@/db/client'
import type { ExerciseUsage } from '@/db/custom-exercises'
import { useLiveQuery } from '@/db/use-live-query'
import { Button } from '@/ui/button'
import { ConfirmButton } from '@/ui/confirm-button'
import { SheetBack } from '@/ui/sheet-back'

import { ReplacementPicker } from '../workout/replacement-picker'
import { exerciseName, type LibraryEntry } from './library'

/**
 * Below the detail of one of the user's own exercises: edit it, merge it into
 * the exercise it is a second copy of, or delete it. Merging is offered once a
 * workout or a plan holds it, since there is nothing to move before.
 */
export function CustomExerciseActions({
  exercise,
  onEdit,
  onMerge,
  onDeleted,
}: {
  exercise: Exercise
  onEdit: () => void
  onMerge: (usage: ExerciseUsage) => void
  onDeleted: () => void
}) {
  const t = useTranslations('customExercise')
  const { id } = exercise
  const usage = useLiveQuery(useCallback(() => customExercises.usage(id), [id]))
  const used = usage !== undefined && usage.workouts + usage.planDays > 0
  return (
    <div className="flex flex-col gap-12">
      <Button kind="second" onClick={onEdit}>
        {t('edit')}
      </Button>
      {used && (
        <Button
          kind="second"
          onClick={() => {
            onMerge(usage)
          }}
        >
          {t('merge')}
        </Button>
      )}
      {usage && (
        <ConfirmButton
          label={t('delete')}
          confirmLabel={used ? t('deleteConfirmUsed', { ...usage }) : t('deleteConfirm')}
          onConfirm={() => {
            void customExercises.remove(id).then(onDeleted)
          }}
        />
      )}
    </div>
  )
}

/** Picks the exercise to merge into, then says what moves before it does. */
export function MergeExercise({
  exercise,
  usage,
  onBack,
  onMerged,
}: {
  exercise: Exercise
  usage: ExerciseUsage
  onBack: () => void
  onMerged: (into: LibraryEntry) => void
}) {
  const t = useTranslations('customExercise')
  const locale = useLocale()
  const [into, setInto] = useState<LibraryEntry | null>(null)
  const [merging, setMerging] = useState(false)
  const from = exerciseName(exercise, locale)

  return (
    <>
      {/* Kept mounted, so its search survives the way back. */}
      <div hidden={into !== null} className="flex flex-col gap-12">
        <SheetBack label={from} onBack={onBack} />
        <ReplacementPicker
          from={{ ...exercise, custom: true }}
          hint={t('mergeHint', { name: from })}
          onPick={setInto}
        />
      </div>
      {into && (
        <div className="flex flex-col gap-20">
          <SheetBack
            label={t('mergeOther')}
            onBack={() => {
              setInto(null)
            }}
          />
          <p className="text-body text-ink">
            {t('mergeBody', { from, into: exerciseName(into, locale), ...usage })}
          </p>
          <Button
            kind="main"
            busy={merging}
            onClick={() => {
              setMerging(true)
              void customExercises
                .merge(exercise.id, into.id)
                .then(() => {
                  onMerged(into)
                })
                .finally(() => {
                  setMerging(false)
                })
            }}
          >
            {t('mergeConfirm', { ...usage })}
          </Button>
        </div>
      )}
    </>
  )
}
