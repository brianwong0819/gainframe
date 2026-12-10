'use client'

import { displayWeight, domainConfig, type Milestone, type MilestoneGoal } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { exerciseName } from '@/features/exercises/library'

import type { JourneyView } from './use-journey'

/** The words for a milestone or a goal, with a lift in the exercise's own unit. */
export function useMilestoneText(view: JourneyView) {
  const t = useTranslations('journey.milestones')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })

  const liftWeight = (exerciseId: string, kg: number) => {
    const unit = view.units.get(exerciseId) ?? 'kg'
    return { weight: number.format(displayWeight(kg, unit)), unit: tWorkout(`unit.${unit}`) }
  }

  const goal = (each: MilestoneGoal | Milestone): string => {
    switch (each.kind) {
      case 'firstWorkout':
        return t('goal.firstWorkout')
      case 'workouts':
        return t('goal.workouts', { count: each.count })
      case 'streak':
        return t('goal.streak', { weeks: each.weeks, per: domainConfig.journey.streakWorkouts })
      case 'weightGain':
        return t('goal.weightGain', { kg: number.format(each.kg) })
      case 'lift': {
        const entry = view.exercises.get(each.exerciseId)
        const name = entry === undefined ? '' : exerciseName(entry, locale)
        return t('goal.lift', { name, ...liftWeight(each.exerciseId, each.kg) })
      }
    }
  }

  const remaining = (next: NonNullable<JourneyView['milestones']['next']>): string => {
    const { goal: target } = next
    // Rounded up to a tenth, so a goal not yet reached never shows 0.
    const left = Math.max(0.1, Math.ceil(next.remaining * 10) / 10)
    switch (target.kind) {
      case 'workouts':
        return t('remaining.workouts', { count: Math.ceil(left) })
      case 'streak':
        return t('remaining.streak', { count: Math.ceil(left) })
      case 'weightGain':
        return t('remaining.weight', { value: number.format(left), unit: tWorkout('unit.kg') })
      case 'lift': {
        const { weight, unit } = liftWeight(target.exerciseId, left)
        return t('remaining.weight', { value: weight, unit })
      }
    }
  }

  return { goal, remaining }
}
