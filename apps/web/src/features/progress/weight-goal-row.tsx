'use client'

import {
  type DailyWeight,
  type LocalDate,
  type Phase,
  type WeightGoal,
  weightGoalProgress,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { CardRowContent } from '@/ui/card-row'
import { Pressable } from '@/ui/pressable'

import { useGoalFormat } from './use-goal-format'
import { WeightGoalSheet } from './weight-goal-sheet'

/**
 * The goal weight on the weight page ("Goal weight" in docs/design/progress.md):
 * one row that sets a goal, or says what is left and about when it is reached,
 * and opens the sheet that changes it. `days` holds at least one weigh-in.
 */
export function WeightGoalRow({
  goal,
  days,
  averageKg,
  phase,
  today,
}: {
  goal: WeightGoal | null
  days: readonly DailyWeight[]
  averageKg: number
  phase: Phase | null
  today: LocalDate
}) {
  const t = useTranslations('weightGoal')
  const locale = useLocale()
  const { kg, tenth, arrivalLine } = useGoalFormat(locale)
  // The key mounts the sheet afresh on each opening, so it starts from the stored goal.
  const [sheet, setSheet] = useState({ open: false, key: 0 })
  const progress = goal === null ? null : weightGoalProgress(goal, days, today)

  let title = t('set')
  let line = t('setHint')
  if (goal !== null && progress?.kind === 'reached') {
    title = t('reached', { goal: kg.format(goal.goalKg) })
    line = t('reachedHint')
  } else if (goal !== null && progress?.kind === 'left') {
    title = t('left', { goal: kg.format(goal.goalKg), left: tenth.format(progress.leftKg) })
    line = arrivalLine(progress.arrival)
  }

  return (
    <section className="rounded-group bg-surface px-16 py-4">
      <Pressable
        onClick={() => {
          setSheet(({ key }) => ({ open: true, key: key + 1 }))
        }}
        className="flex w-full items-center justify-between gap-12 py-12 text-left"
      >
        <CardRowContent title={title}>
          <span className="text-label text-ink-2">{line}</span>
        </CardRowContent>
      </Pressable>
      <WeightGoalSheet
        key={sheet.key}
        open={sheet.open}
        onClose={() => {
          setSheet(({ key }) => ({ open: false, key }))
        }}
        // A goal that is reached gives way to a suggestion for the next one.
        currentKg={progress?.kind === 'left' ? (goal?.goalKg ?? null) : null}
        hasGoal={goal !== null}
        days={days}
        averageKg={averageKg}
        phase={phase}
        today={today}
      />
    </section>
  )
}
