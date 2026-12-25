'use client'

import type { LocalDate, Meal } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { useToday } from '@/i18n/use-today'
import { Button } from '@/ui/button'
import { DayButtons } from '@/ui/day-buttons'

import { formatDay } from '../history/dates'

// The day a meal counts for, in its sheet (M3-19). The arrows only pick a day,
// up to today; the button under them moves the meal there.
export function MealDayRow({ meal, onMove }: { meal: Meal; onMove: (day: LocalDate) => void }) {
  const t = useTranslations('food')
  const locale = useLocale()
  const today = useToday()
  const [picked, setPicked] = useState(meal.localDate)
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between gap-12">
        <span className="text-label text-ink-2" aria-live="polite">
          {t('mealDay', { day: formatDay(picked, locale) })}
        </span>
        <DayButtons date={picked} today={today} onChange={setPicked} ground="bg-sunk" />
      </div>
      {picked !== meal.localDate && (
        <Button
          kind="main"
          size="small"
          onClick={() => {
            onMove(picked)
          }}
        >
          {t('moveMeal', { day: formatDay(picked, locale) })}
        </Button>
      )}
    </div>
  )
}
