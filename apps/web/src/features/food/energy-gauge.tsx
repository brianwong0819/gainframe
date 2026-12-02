'use client'

import { energyBalance, type Phase } from '@gainframe/shared'
import { motion, useReducedMotion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'

import { reducedFade, std } from '@/ui/motion'
import { RollingNumber } from '@/ui/rolling-number'

// The day's energy under the protein figures (M4-03, "Food logging" in
// design-system.md): eaten / target with the surplus against maintenance, then
// a thin track in two parts split at maintenance. In a bulk the first part
// fills in `--ink-3` up to maintenance and the second, the planned surplus,
// in `--accent`, so the colour appears only once the day is in surplus; each
// part slides to its new length when a meal is logged. A gap is never
// `--short`: the energy balance is judged over the whole day.
export function EnergyGauge({
  eatenKcal,
  targetKcal,
  phase,
}: {
  eatenKcal: number
  targetKcal: number
  phase: Phase | null
}) {
  const t = useTranslations('food')
  const locale = useLocale()
  const reduced = useReducedMotion() === true
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const signedKcal = (kcal: number) =>
    `${kcal > 0 ? '+' : kcal < 0 ? '−' : ''}${whole.format(Math.abs(kcal))}`
  const balance = energyBalance(eatenKcal, targetKcal, phase)
  const split = Math.min(targetKcal, balance?.maintenanceKcal ?? targetKcal)
  const end = Math.max(targetKcal, balance?.maintenanceKcal ?? targetKcal)
  const parts = [
    { from: 0, to: split, fill: 'bg-ink-3' },
    { from: split, to: end, fill: phase === 'bulk' ? 'bg-accent' : 'bg-ink-3' },
  ].filter(({ from, to }) => to > from)
  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-baseline justify-between gap-12 text-label">
        <span className="num text-ink-2">
          {t('energyOfTarget', {
            eaten: whole.format(eatenKcal),
            target: whole.format(targetKcal),
          })}
        </span>
        {balance !== null && (
          <span className="flex items-baseline gap-4 text-ink-2">
            {t('surplus')}
            <span className="num text-ink">
              <RollingNumber value={signedKcal(Math.round(balance.balanceKcal))} />
            </span>
          </span>
        )}
      </div>
      <div aria-hidden className="flex h-4 gap-4">
        {parts.map(({ from, to, fill }) => (
          <span
            key={from}
            className="h-full overflow-hidden rounded-full bg-sunk"
            style={{ flexGrow: to - from, flexBasis: 0 }}
          >
            <motion.span
              data-testid={`energy-fill-${String(from)}`}
              className={`block h-full origin-left rounded-full ${fill}`}
              initial={false}
              animate={{ scaleX: Math.min(1, Math.max(0, (eatenKcal - from) / (to - from))) }}
              transition={reduced ? reducedFade : std}
            />
          </span>
        ))}
      </div>
    </div>
  )
}
