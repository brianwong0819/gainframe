'use client'

import { displayWeight, domainConfig } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { formatShortDay } from '@/features/history/dates'
import { formatSetWeight } from '@/features/workout/exercise-info'

import type { PlateauVerdict } from './use-strength'

/**
 * The plateau card on the exercise page ("Plateau verdict" in
 * docs/design-system.md): the one rule-based suggestion, why it was chosen,
 * and the best workout the lift has not passed since.
 */
export function PlateauCard({ verdict }: { verdict: PlateauVerdict }) {
  const t = useTranslations('progress.strength.plateau')
  const tMuscle = useTranslations('muscle')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const { plateau, advice, unit, bodyweight } = verdict
  const sets = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const weight = (kg: number) =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(displayWeight(kg, unit))} ${tWorkout(`unit.${unit}`)}`
  const { high, target } = domainConfig.muscleVolume.zones
  const weeks = Math.floor(plateau.days / 7)
  const percent = Math.round(
    (advice.kind === 'lighterWeek' ? advice.share : domainConfig.plateau.dropShare) * 100,
  )

  let title: string
  let reason: string
  switch (advice.kind) {
    case 'moreSets':
      title = t('moreSets.title', { sets: advice.addSets, muscle: tMuscle(advice.muscle) })
      reason = t('moreSets.reason', {
        muscle: tMuscle(advice.muscle),
        sets: sets.format(advice.weeklySets),
        weeks,
        target,
      })
      break
    case 'lighterWeek':
      title = t('lighterWeek.title')
      reason =
        advice.muscle === null || advice.weeklySets === null
          ? t('lighterWeek.enoughNoMuscle', { percent })
          : t(`lighterWeek.${advice.reason}`, {
              muscle: tMuscle(advice.muscle),
              sets: sets.format(advice.weeklySets),
              weeks,
              high,
              percent,
            })
      break
    case 'harder':
      title = t('harder.title')
      reason =
        advice.muscle === null || advice.weeklySets === null
          ? t('harder.noMuscle', { reps: plateau.best.set.reps })
          : t('harder.reason', {
              muscle: tMuscle(advice.muscle),
              sets: sets.format(advice.weeklySets),
              weeks,
              reps: plateau.best.set.reps,
            })
      break
    case 'dropLoad':
      title = t('dropLoad.title', { weight: weight(advice.toKg) })
      reason = t('dropLoad.reason', {
        workouts: advice.workouts,
        reps: advice.repsMin,
        from: weight(advice.fromKg),
        percent,
      })
      break
  }

  const best = plateau.best.set
  return (
    <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
      <h2 className="text-label text-ink-2">{t('heading')}</h2>
      <p className="text-body font-semibold">{title}</p>
      <p className="text-body text-ink-2">{reason}</p>
      <p className="num text-label text-ink-3">
        {t('basis', {
          date: formatShortDay(plateau.best.localDate, locale),
          set: `${bodyweight ? formatSetWeight(best.weightKg, unit, true, tWorkout('bodyweight')) : weight(best.weightKg)} × ${best.reps.toString()}`,
          count: plateau.workoutsSince,
        })}
      </p>
    </section>
  )
}
