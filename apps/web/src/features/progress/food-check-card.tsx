'use client'

import {
  addDays,
  domainConfig,
  foodCheck,
  fullDays,
  type LocalDate,
  type Phase,
  type RateStatus,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { db } from '@/db/client'
import { intakeByDay } from '@/db/food'
import { currentTargets } from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { keepTogether } from '@/i18n/keep-together'
import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'
import { Tag } from '@/ui/tag'

const { days: SPAN, minLoggedDays, closeKcal } = domainConfig.foodCheck

/**
 * "Compare with the food log" on the weight page ("Progress charts" in
 * docs/design/progress.md): over the full days (`fullDays`) of the fourteen
 * before today, the average energy against the daily target and the days the protein target was met,
 * and, while gaining, the likely cause when the weight moves too slowly,
 * too fast or down. Hidden until daily targets are set.
 */
export function FoodCheckCard({
  today,
  status,
  phase,
}: {
  today: LocalDate
  status: RateStatus | null
  phase: Phase | null
}) {
  const t = useTranslations('progress.foodCheck')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const read = useCallback(async () => {
    const targets = await currentTargets(db)
    if (targets === null) return null
    const days = await intakeByDay(db, addDays(today, -SPAN), addDays(today, -1))
    return {
      check: foodCheck(fullDays(days).full, targets),
      kcalTarget: targets.kcal,
    }
  }, [today])
  const result = useLiveQuery(read)
  if (result === undefined || result === null) return null
  const { check, kcalTarget } = result

  const enough = check.loggedDays >= minLoggedDays
  const gap = Math.abs(check.kcalVsTarget)
  const energy = gap < closeKcal ? 'close' : check.kcalVsTarget > 0 ? 'above' : 'below'
  // Causes are written for gaining, the phase the app is built around.
  let cause: string | null = null
  if (enough && (phase ?? 'bulk') === 'bulk') {
    if (status === 'onTarget')
      cause =
        energy === 'close'
          ? t('causeOnTarget')
          : t('causeOnTargetSet', { kcal: whole.format(kcalTarget + check.kcalVsTarget) })
    else if (status === 'tooSlow')
      cause = energy === 'below' ? t('causeEatMore') : t('causeUnlogged')
    else if (status === 'losing')
      cause = energy === 'below' ? t('causeLosingEatMore') : t('causeLosingUnlogged')
    else if (status === 'tooFast') cause = t('causeTooFast')
  }

  return (
    <section className="flex flex-col gap-8 rounded-group bg-surface px-16 pt-16 pb-4">
      <div className="flex items-center justify-between gap-12">
        <h2 className="text-label text-ink-2">{t('heading')}</h2>
        <Tag tone="plain">{t('source')}</Tag>
      </div>
      {enough ? (
        <>
          {cause !== null && <p className="text-body font-semibold">{cause}</p>}
          <p className={cause === null ? 'text-body' : 'text-label text-ink-2'}>
            {keepTogether(t(`energy.${energy}`, { kcal: whole.format(gap) }))}
            {keepTogether(t('protein', { met: check.proteinMetDays, full: check.loggedDays }))}
          </p>
        </>
      ) : (
        <p className="text-body text-ink-2">
          {t('notEnough', { full: check.loggedDays, min: minLoggedDays })}
        </p>
      )}
      <PressableLink
        href="/food"
        className="flex items-center justify-between border-t border-line py-12 text-body font-semibold"
      >
        {t('openFood')}
        <span className="text-ink-3">
          <Chevron direction="right" />
        </span>
      </PressableLink>
    </section>
  )
}
