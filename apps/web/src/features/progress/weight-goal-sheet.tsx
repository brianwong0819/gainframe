'use client'

import {
  type DailyWeight,
  domainConfig,
  type LocalDate,
  type Phase,
  suggestedGoalKg,
  weightGoalProgress,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { weightGoals } from '@/db/client'
import { parseBodyWeight, stepTenth } from '@/features/body/weigh-in'
import { Button } from '@/ui/button'
import { ConfirmButton } from '@/ui/confirm-button'
import { Sheet } from '@/ui/sheet'
import { Stepper } from '@/ui/stepper'

import { useGoalFormat } from './use-goal-format'

const { stepKg } = domainConfig.weightGoal

/**
 * Sets, changes or removes the goal weight. The stepper starts from `currentKg`,
 * the goal in force, or from a suggestion, and the lines under it say what the
 * entered goal means before it is saved: how far it is and about when.
 */
export function WeightGoalSheet({
  open,
  onClose,
  currentKg,
  hasGoal,
  days,
  averageKg: average,
  phase,
  today,
}: {
  open: boolean
  onClose: () => void
  currentKg: number | null
  hasGoal: boolean
  days: readonly DailyWeight[]
  averageKg: number
  phase: Phase | null
  today: LocalDate
}) {
  const t = useTranslations('weightGoal')
  const locale = useLocale()
  const { kg, tenth, arrivalLine } = useGoalFormat(locale)
  const averageKg = Math.round(average * 10) / 10
  const [goalKg, setGoalKg] = useState(currentKg ?? suggestedGoalKg(averageKg, phase))
  // As it was on opening, so nothing moves while the sheet closes after a save.
  const [removable] = useState(hasGoal)
  const [saving, setSaving] = useState(false)

  const goal = { goalKg, startKg: averageKg }
  const progress = weightGoalProgress(goal, days, today)
  const left = progress?.kind === 'left' ? progress : null

  return (
    <Sheet open={open} onClose={onClose} title={t('title')} closeLabel={t('close')}>
      <div className="flex flex-col gap-16">
        <Stepper
          value={kg.format(goalKg)}
          editValue={String(goalKg)}
          inputMode="decimal"
          label={t('field')}
          unit="kg"
          onEnter={(text) => {
            const typed = parseBodyWeight(text)
            if (typed !== null) setGoalKg(Math.round(typed * 10) / 10)
          }}
          canDecrease={parseBodyWeight(String(stepTenth(goalKg, stepKg, -1))) !== null}
          decreaseLabel={t('down')}
          increaseLabel={t('up')}
          onStep={(direction) => {
            const next = stepTenth(goalKg, stepKg, direction)
            if (parseBodyWeight(String(next)) !== null) setGoalKg(next)
          }}
        />
        <div className="flex flex-col gap-4" aria-live="polite">
          <p className="text-body">
            {left === null
              ? t('same', { weight: tenth.format(averageKg) })
              : t(goalKg < averageKg ? 'below' : 'above', {
                  weight: tenth.format(averageKg),
                  left: tenth.format(left.leftKg),
                })}
          </p>
          {/* Room for two lines, so the button stays put while the goal changes. */}
          <p className="min-h-40 text-label text-ink-2">
            {left === null ? t('sameHint') : arrivalLine(left.arrival)}
          </p>
        </div>
        <p className="text-label text-ink-3">{t('tip')}</p>
        {removable && (
          <ConfirmButton
            label={t('remove')}
            confirmLabel={t('confirmRemove')}
            onConfirm={() => {
              onClose()
              void weightGoals.remove()
            }}
          />
        )}
        <div className="sheet-footer flex flex-col gap-8">
          <Button
            kind="main"
            busy={saving}
            disabled={left === null}
            onClick={() => {
              setSaving(true)
              void weightGoals.set(goal).then(onClose)
            }}
          >
            {t('save', { goal: kg.format(goalKg) })}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
