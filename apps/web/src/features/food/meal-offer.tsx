'use client'

import { type MealType, mealTypeAt } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { SEPARATOR } from '@/i18n/keep-together'
import { db, repositories } from '@/db/client'
import { logMeal, type MealOffer as Offer, mealToOffer } from '@/db/food'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { useHour, useToday } from '@/i18n/use-today'
import { Button } from '@/ui/button'
import { Unfold } from '@/ui/unfold'

// One meal to log in one tap (`mealToOffer`): "Your usual breakfast?" in the
// morning once the app knows it, otherwise "Same breakfast as yesterday?" when
// yesterday's meal of the current type was routine. The card is hidden when
// nothing qualifies and leaves once today has a meal of that type, so logging
// it (or any other meal of the type) removes it.
export function MealOffer({ onLogged }: { onLogged: (mealId: string, name: string) => void }) {
  const today = useToday()
  const mealType = mealTypeAt(Math.floor(useHour()))
  const readOffer = useCallback(() => mealToOffer(db, today, mealType), [today, mealType])
  const offer = useLiveQuery(readOffer)
  if (offer === undefined) return null
  return (
    <Unfold open={offer !== null} className="-mt-20">
      {offer !== null && <OfferCard offer={offer} mealType={mealType} onLogged={onLogged} />}
    </Unfold>
  )
}

function OfferCard({
  offer,
  mealType,
  onLogged,
}: {
  offer: Offer
  mealType: MealType
  onLogged: (mealId: string, name: string) => void
}) {
  const t = useTranslations('food')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const { from, name } = offer
  const items = offer.items.map((item) => item.name).join(SEPARATOR)
  const proteinG = offer.items.reduce((total, item) => total + item.proteinG, 0)
  return (
    <div className="pt-20">
      <section className="flex items-center justify-between gap-12 rounded-group bg-surface p-16">
        <span className="flex min-w-0 flex-col gap-4">
          <span className="text-body text-ink">
            {from === 'usual' ? t('usualBreakfastTitle') : t('repeatTitle', { mealType })}
          </span>
          <span className="truncate text-label text-ink-2">{items}</span>
          <span className="num text-label text-accent">
            {t('proteinShort', { value: whole.format(proteinG) })}
          </span>
        </span>
        <Button
          kind="second"
          size="small"
          aria-label={
            from === 'usual'
              ? t('usualBreakfastLogLabel', { items })
              : t('repeatLogLabel', { mealType, items })
          }
          onClick={() => {
            void logMeal(db, repositories, {
              eatenAt: new Date().toISOString(),
              timeZone: deviceTimeZone(),
              mealType,
              name,
              items: offer.items,
            }).then((meal) => {
              onLogged(meal.id, name ?? offer.items[0]?.name ?? '')
            })
          }}
          className="shrink-0"
        >
          {t('repeatLog')}
        </Button>
      </section>
    </div>
  )
}
