'use client'

import { mealTypeAt, toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { db, repositories } from '@/db/client'
import { logMealAgain, mealToRepeat } from '@/db/food'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Pressable } from '@/ui/pressable'

const readOffer = () => {
  const now = new Date()
  return mealToRepeat(
    db,
    toLocalDate(now.toISOString(), deviceTimeZone()),
    mealTypeAt(now.getHours()),
  )
}

// "Same breakfast as yesterday?": yesterday's meal of the current meal type,
// offered in one tap when all its items are habit foods (`repeatOffer`). The
// card is hidden when nothing qualifies and leaves once today has a meal of
// that type, so logging it (or any other meal of the type) removes it.
export function RepeatOffer({ onLogged }: { onLogged: (mealId: string, name: string) => void }) {
  const t = useTranslations('food')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const offer = useLiveQuery(readOffer)
  if (offer === undefined || offer === null) return null
  const items = offer.items.map((item) => item.name).join(' · ')
  return (
    <section className="flex items-center justify-between gap-12 rounded-group bg-surface p-16">
      <span className="flex min-w-0 flex-col gap-4">
        <span className="text-body text-ink">
          {t('repeatTitle', { mealType: offer.meal.mealType })}
        </span>
        <span className="truncate text-label text-ink-2">{items}</span>
        <span className="num text-label text-accent">
          {t('proteinShort', { value: whole.format(offer.totals.proteinG) })}
        </span>
      </span>
      <Pressable
        aria-label={t('repeatLogLabel', { mealType: offer.meal.mealType, items })}
        onClick={() => {
          void logMealAgain(
            db,
            repositories,
            offer,
            new Date().toISOString(),
            deviceTimeZone(),
          ).then((meal) => {
            onLogged(meal.id, offer.meal.name ?? offer.items[0]?.name ?? '')
          })
        }}
        className="shrink-0 rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink"
      >
        {t('repeatLog')}
      </Pressable>
    </section>
  )
}
