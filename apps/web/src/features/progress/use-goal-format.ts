import type { GoalArrival } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { formatMonth } from '@/features/history/dates'

/** How the goal row and its sheet write a goal, what is left and when it is reached. */
export function useGoalFormat(locale: string) {
  const t = useTranslations('weightGoal.arrival')
  return {
    // A goal is mostly a whole number: "70", "72.5".
    kg: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }),
    tenth: new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    arrivalLine: (arrival: GoalArrival) =>
      arrival.kind === 'month'
        ? t('month', { month: formatMonth(arrival.month, locale) })
        : t(arrival.kind),
  }
}
