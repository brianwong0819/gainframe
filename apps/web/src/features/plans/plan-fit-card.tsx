'use client'

import {
  domainConfig,
  type LocalDate,
  muscleHeat,
  type PlanSetAdvice,
  toLocalDate,
  TRAINED_MUSCLES,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { useLiveQuery } from '@/db/use-live-query'
import { MuscleMap } from '@/features/exercises/muscle-map'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Pressable, PressableLink } from '@/ui/pressable'
import { Verdict } from '@/ui/verdict'

import { useSetsFormat } from '../progress/muscle-section'
import { type ApplyPlanSets, PlanSets } from './plan-sets'
import { readPlanFit } from './read-plan-fit'
import { WeeklySetsGrid } from './weekly-sets-grid'

/**
 * "Does the plan fit" (M9-14, docs/design/progress.md) on a plan's page: the sets
 * a week the plan gives each muscle at the user's own training frequency, the
 * groups that stay short, and one tap that adds the missing sets, or the way to
 * an exercise for a group the plan cannot raise. Nothing for a plan with a day
 * still empty.
 */
export function PlanFitCard({ planId, onApply }: { planId: string; onApply: ApplyPlanSets }) {
  const t = useTranslations('plans.fit')
  const tMuscle = useTranslations('muscle')
  const tMuscles = useTranslations('progress.muscles')
  const locale = useLocale()
  const formatSets = useSetsFormat()
  const [today] = useState<LocalDate>(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const [open, setOpen] = useState(false)
  const read = useCallback(() => readPlanFit(today, planId), [today, planId])
  const result = useLiveQuery(read)
  if (!result?.fit) return null

  const { fit, isCurrent, low, lowPlan, data } = result
  const { effective } = domainConfig.muscleVolume.zones
  const list = new Intl.ListFormat(locale, { style: 'narrow', type: 'conjunction' })
  // A group Today's card also names gets the answer of that card.
  const answers = fit.short.map(({ muscle, changes }) => {
    const shown: PlanSetAdvice | null = changes.length > 0 ? { kind: 'add', changes } : null
    const named = isCurrent && low?.muscle === muscle && lowPlan?.kind !== 'enough'
    return { muscle, advice: named ? lowPlan : shown }
  })
  const changes = answers.flatMap(({ advice }) => (advice?.kind === 'add' ? advice.changes : []))
  const toFind = answers.filter(({ advice }) => advice === null)

  return (
    <section
      aria-labelledby="plan-fit-heading"
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <div className="flex items-center gap-16">
        <div className="flex min-w-0 flex-1 flex-col gap-8">
          <h2 id="plan-fit-heading" className="text-body font-semibold">
            {t('heading')}
          </h2>
          {fit.short.length === 0 ? (
            <Verdict tone="ok" word={t('enough')}>
              {t('enoughDetail', { effective })}
            </Verdict>
          ) : (
            <Verdict tone="attention" word={t('short')}>
              {t('shortDetail', {
                effective,
                list: list.format(
                  fit.short.map(({ muscle, weeklySets }) =>
                    t('muscleSets', { muscle: tMuscle(muscle), sets: formatSets(weeklySets) }),
                  ),
                ),
              })}
            </Verdict>
          )}
          <p className="text-label text-ink-3">
            {t(`basis.${fit.frequency.basis}`, { days: fit.frequency.daysPerWeek })}
          </p>
        </div>
        <div className="w-1/4 shrink-0">
          <MuscleMap
            levels={Object.fromEntries(
              TRAINED_MUSCLES.map((muscle) => [muscle, muscleHeat(fit.weeklySets[muscle])]),
            )}
            label={t('figureLabel')}
          />
        </div>
      </div>
      {answers.map(
        ({ muscle, advice }) =>
          advice?.kind === 'ahead' && (
            <PlanSets key={muscle} advice={advice} custom={data.custom} onApply={onApply} />
          ),
      )}
      {changes.length > 0 && (
        <PlanSets advice={{ kind: 'add', changes }} custom={data.custom} onApply={onApply} />
      )}
      {toFind.length > 0 && (
        <div className="flex flex-wrap gap-8">
          {toFind.map(({ muscle }) => (
            <PressableLink
              key={muscle}
              href={`/workout/exercises#${muscle}`}
              className="rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink"
            >
              {tMuscles('find', { muscle: tMuscle(muscle) })}
            </PressableLink>
          ))}
        </div>
      )}
      <Pressable
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
        }}
        className="-my-8 self-start py-12 text-label font-semibold text-accent"
      >
        {t(open ? 'hideAll' : 'showAll')}
      </Pressable>
      {open && <WeeklySetsGrid weekly={fit.weeklySets} />}
    </section>
  )
}
