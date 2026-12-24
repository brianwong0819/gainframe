'use client'

import { domainConfig, mealTypeAt, type PastFood } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { db, repositories } from '@/db/client'
import { habitFoods, logMeal } from '@/db/food'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { useToday } from '@/i18n/use-today'
import { Pressable } from '@/ui/pressable'
import { Group } from '@/ui/group'

/** Logs one portion of a past food now, as its own meal typed by the time of day. */
export async function logPortion(food: PastFood) {
  const now = new Date()
  return logMeal(db, repositories, {
    eatenAt: now.toISOString(),
    timeZone: deviceTimeZone(),
    mealType: mealTypeAt(now.getHours()),
    items: [
      {
        name: food.name,
        grams: food.grams,
        proteinG: food.proteinG,
        kcal: food.kcal,
        source: 'frequent',
        aiRaw: null,
      },
    ],
  })
}

// The user's frequent foods as one row of pills that scrolls sideways; a tap
// logs one portion at once (design/food.md, "Food logging": the 10-second
// path). Only foods eaten on several different days appear; the row is hidden
// until one does. A long name is cut at three quarters of the strip, so the
// next pill still shows.
export function FrequentFoods({ onLogged }: { onLogged: (mealId: string, name: string) => void }) {
  const t = useTranslations('food')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const today = useToday()
  const readFrequent = useCallback(
    () => habitFoods(db, today).then((foods) => foods.slice(0, domainConfig.frequentFoods)),
    [today],
  )
  const foods = useLiveQuery(readFrequent)
  if (foods === undefined || foods.length === 0) return null
  return (
    <Group heading={t('frequent')}>
      <ul className="flex gap-8 overflow-x-auto">
        {foods.map((food) => (
          <li key={food.name} className="max-w-3/4 shrink-0">
            <Pressable
              aria-label={t('logPortionProtein', {
                name: food.name,
                value: whole.format(food.proteinG),
              })}
              onClick={() => {
                void logPortion(food).then((meal) => {
                  onLogged(meal.id, food.name)
                })
              }}
              className="flex max-w-full flex-col items-start rounded-ctl bg-surface px-16 py-8 text-left"
            >
              <span className="max-w-full truncate text-body text-ink">{food.name}</span>
              <span className="num text-label text-accent">
                {t('proteinShort', { value: whole.format(food.proteinG) })}
              </span>
            </Pressable>
          </li>
        ))}
      </ul>
    </Group>
  )
}
