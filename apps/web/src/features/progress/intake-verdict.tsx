'use client'

import {
  domainConfig,
  type FoodCheck,
  type IntakeCheck,
  type Phase,
  proteinReached,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { Verdict } from '@/ui/verdict'

type SpanCheck = IntakeCheck<unknown>

/** The days on target as the large number; a dash while no day can be judged. */
export function ProteinCount({ check }: { check: SpanCheck }) {
  const t = useTranslations('progress.protein')
  if (check.proteinDays === 0) return <span className="num text-title">–</span>
  return (
    <>
      <span className="num text-title">{check.proteinMetDays.toString()}</span>
      <span className="text-label text-ink-2">{t('metOf', { logged: check.proteinDays })}</span>
    </>
  )
}

/**
 * The protein verdict for a span of days: on target on average, or the
 * average shortfall a day, then the average and the target; beneath it, how
 * many partly logged days were left out.
 */
export function ProteinVerdict({ check, targetG }: { check: SpanCheck; targetG: number }) {
  const t = useTranslations('progress.protein')
  const count = check.leftOut.length
  return (
    <>
      <AverageVerdict check={check} targetG={targetG} />
      {count > 0 && <p className="text-label text-ink-2">{t('partialDays', { count })}</p>}
    </>
  )
}

function AverageVerdict({ check, targetG }: { check: SpanCheck; targetG: number }) {
  const t = useTranslations('progress.protein')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const average = check.full.averageProteinG
  if (average === null) {
    const logged = check.proteinDays + check.leftOut.length > 0
    return <p className="text-label text-ink-2">{logged ? t('noFullDay') : t('noneLogged')}</p>
  }
  const figures = t('averageLine', {
    average: whole.format(average),
    target: whole.format(targetG),
  })
  return proteinReached(average, targetG) ? (
    <Verdict tone="ok" word={t('onTarget')}>
      {figures}
    </Verdict>
  ) : (
    <Verdict tone="attention" word={t('short', { grams: whole.format(targetG - average) })}>
      {figures}
    </Verdict>
  )
}

/**
 * The energy verdict for a span of days: the average a day against the
 * target. A gap is a shortfall (`--short`) only when it works against the
 * phase: under the target while gaining, over it while cutting.
 */
export function EnergyVerdict({
  check,
  targetKcal,
  phase,
}: {
  check: FoodCheck
  targetKcal: number
  phase: Phase | null
}) {
  const t = useTranslations('progress.protein')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  if (check.loggedDays === 0) return null
  const gap = check.kcalVsTarget
  const figures = t('kcalTarget', { kcal: whole.format(targetKcal) })
  if (Math.abs(gap) < domainConfig.foodCheck.closeKcal) {
    return (
      <Verdict tone="ok" word={t('kcalClose')}>
        {figures}
      </Verdict>
    )
  }
  const against = (phase ?? 'bulk') === 'bulk' ? gap < 0 : phase === 'cut' && gap > 0
  return (
    <Verdict
      tone={against ? 'attention' : 'plain'}
      word={t(gap > 0 ? 'kcalAbove' : 'kcalBelow', { kcal: whole.format(Math.abs(gap)) })}
    >
      {figures}
    </Verdict>
  )
}
