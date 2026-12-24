'use client'

import { energyBalance, energyVerdict, type Phase } from '@gainframe/shared'
import { motion, useReducedMotion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'

import { reducedFade, std } from '@/ui/motion'
import { RollingNumber } from '@/ui/rolling-number'

// The day's energy under the protein figures (M4-03, "Food logging" in
// design/food.md): eaten / target with what is left to eat or, once the target
// is reached or the day is over, the balance against maintenance; then a thin
// track in two parts split at maintenance. In a bulk the first part fills in
// `--ink-3` up to maintenance and the second, the planned surplus, in
// `--accent`, so the colour appears only once the day is in surplus; each part
// slides to its new length when a meal is logged. A gap is never
// `--short`: the energy balance is judged over the whole day.
export function EnergyGauge({
  eatenKcal,
  targetKcal,
  phase,
  past,
}: {
  eatenKcal: number
  targetKcal: number
  phase: Phase | null
  /** A day before today, which is over. */
  past: boolean
}) {
  const t = useTranslations('food')
  const locale = useLocale()
  const reduced = useReducedMotion() === true
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const balance = energyBalance(eatenKcal, targetKcal, phase)
  const verdict = energyVerdict(eatenKcal, targetKcal, phase, past)
  const split = Math.min(targetKcal, balance?.maintenanceKcal ?? targetKcal)
  const end = Math.max(targetKcal, balance?.maintenanceKcal ?? targetKcal)
  const parts = [
    { from: 0, to: split, fill: 'bg-ink-3' },
    { from: split, to: end, fill: phase === 'bulk' ? 'bg-accent' : 'bg-ink-3' },
  ].filter(({ from, to }) => to > from)
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-12 gap-y-4 text-label">
        <span className="num text-ink-2">
          {t('energyOfTarget', {
            eaten: whole.format(eatenKcal),
            target: whole.format(targetKcal),
          })}
        </span>
        {verdict !== null && (
          <span className="text-ink-2">
            {verdict.status === 'atMaintenance'
              ? t('energyVerdict.atMaintenance')
              : t.rich(`energyVerdict.${verdict.status}`, {
                  figure: () => (
                    <span className="num text-ink">
                      <RollingNumber value={whole.format(verdict.kcal)} />
                    </span>
                  ),
                })}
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
