'use client'

import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { db } from '@/db/client'
import { foodDay } from '@/db/food'
import { currentTargets } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { exerciseName } from '@/features/exercises/library'
import { lifts } from '@/features/progress/strength-card'
import { useStrengthData } from '@/features/progress/use-strength'
import { deviceTimeZone } from '@/i18n/time-zone'

const STARTERS_MAX = 3

/**
 * The questions offered before the first one (Usability rule 8): worked out
 * from what the app already shows elsewhere, then general ones. A stalled
 * lift (the most trained one the plateau rule flags) and the protein still
 * to eat today, once a meal is logged, come first; undefined while loading.
 */
export function useStarterQuestions(): string[] | undefined {
  const t = useTranslations('coach.starters')
  const locale = useLocale()
  const [today] = useState<LocalDate>(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const strength = useStrengthData()
  const readGap = useCallback(async () => {
    const [day, targets] = await Promise.all([foodDay(db, today), currentTargets(db)])
    if (targets === null || day.meals.length === 0) return null
    const gap = Math.round(targets.proteinG - day.totals.proteinG)
    return gap > 0 ? gap : null
  }, [today])
  const gap = useLiveQuery(readGap)
  if (strength === undefined || gap === undefined) return undefined

  const stalled = lifts(strength, today).find(({ flatWeeks }) => flatWeeks !== null)
  const questions: string[] = []
  if (stalled !== undefined && stalled.flatWeeks !== null) {
    questions.push(
      t('stalledLift', { exercise: exerciseName(stalled.entry, locale), weeks: stalled.flatWeeks }),
    )
  } else questions.push(t('stalled'))
  questions.push(gap === null ? t('protein') : t('proteinGap', { grams: gap }))
  questions.push(t('next'))
  return questions.slice(0, STARTERS_MAX)
}
