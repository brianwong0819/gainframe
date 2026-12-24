'use client'

import type { Exercise, PlanSetAdvice, PlanSetSuggestion } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useCallback, useState } from 'react'

import { db, planStore } from '@/db/client'
import { exerciseName } from '@/features/exercises/library'
import { findExercise } from '@/features/workout/exercise-info'
import { Pressable } from '@/ui/pressable'
import { Toast } from '@/ui/toast'

export type ApplyPlanSets = (changes: PlanSetSuggestion[]) => void

// Every plan row, for `planSetAdvice`. It starts all its reads at once, so
// `useLiveQuery` observes them when it is called beside other reads (L-026).
export async function readPlanRows() {
  const [plans, planDays, planItems] = await Promise.all([
    db.plans.toArray(),
    db.planDays.toArray(),
    db.planItems.toArray(),
  ])
  return { plans, planDays, planItems }
}

/**
 * Writes suggested sets into the current plan and confirms with a toast that
 * undoes them. A page puts `toast` at its end, where it docks above the tab
 * bar, and hands `apply` to the card with the suggestion.
 */
export function usePlanSets(): { apply: ApplyPlanSets; toast: ReactNode } {
  const t = useTranslations('planSets')
  const [applied, setApplied] = useState<{ id: string; changes: PlanSetSuggestion[] } | null>(null)
  const dismiss = useCallback(() => {
    setApplied(null)
  }, [])
  const apply = useCallback((changes: PlanSetSuggestion[]) => {
    void planStore.applySets(changes).then((written) => {
      const done = changes.filter(({ itemId }) => written.some((one) => one.itemId === itemId))
      if (done.length > 0) setApplied({ id: crypto.randomUUID(), changes: done })
    })
  }, [])
  const added = applied?.changes.reduce((sum, { fromSets, toSets }) => sum + toSets - fromSets, 0)
  return {
    apply,
    toast: (
      <Toast
        toast={
          applied === null ? null : { id: applied.id, message: t('applied', { sets: added ?? 0 }) }
        }
        actionLabel={t('undo')}
        onAction={() => {
          if (applied !== null) void planStore.undoSets(applied.changes)
          setApplied(null)
        }}
        onDone={dismiss}
      />
    ),
  }
}

/**
 * "Advice into the plan" (M9-06, docs/design/progress.md), inside a card that
 * suggests more sets: each change by day and exercise with the button that
 * writes it, or the exercise whose planned sets were not all trained lately.
 */
export function PlanSets({
  advice,
  custom,
  onApply,
}: {
  advice: PlanSetAdvice
  custom: readonly Exercise[]
  onApply: ApplyPlanSets
}) {
  const t = useTranslations('planSets')
  const locale = useLocale()
  const nameOf = (exerciseId: string) => exerciseName(findExercise(exerciseId, custom), locale)
  if (advice.kind === 'ahead') {
    return (
      <p className="border-t border-line pt-12 text-body">
        {t(advice.recentSets === 0 ? 'aheadUntrained' : 'ahead', {
          day: advice.dayName,
          exercise: nameOf(advice.exerciseId),
          planned: advice.plannedSets,
          recent: advice.recentSets,
        })}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-12 border-t border-line pt-12">
      <ul className="flex flex-col gap-8" aria-label={t('changes')}>
        {advice.changes.map(({ itemId, dayName, exerciseId, fromSets, toSets }) => (
          <li key={itemId} className="flex items-baseline justify-between gap-12">
            <span className="min-w-0">
              <span className="block text-body">{nameOf(exerciseId)}</span>
              <span className="block text-label text-ink-2">{dayName}</span>
            </span>
            <span className="num shrink-0 text-body font-semibold">
              {t('change', { from: fromSets, to: toSets })}
            </span>
          </li>
        ))}
      </ul>
      <Pressable
        onClick={() => {
          onApply(advice.changes)
        }}
        className="rounded-full bg-sunk px-16 py-12 text-body font-semibold text-ink"
      >
        {t('apply')}
      </Pressable>
    </div>
  )
}
