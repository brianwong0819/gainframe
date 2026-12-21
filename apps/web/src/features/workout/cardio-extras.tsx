'use client'

import {
  type CardioExtra,
  parseCardioExtra,
  stepCardioExtra,
  type WorkoutSet,
} from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { repositories, workoutSession } from '@/db/client'
import { Stepper } from '@/ui/stepper'

// In the order a machine's summary screen usually lists them.
const FIELDS: readonly CardioExtra[] = ['avgHeartRateBpm', 'energyKcal', 'inclinePct', 'floors']

// The optional figures a cardio machine shows after a set (M1-14): average
// heart rate, incline, floors and its own energy figure. Each reads "—" until
// set; the minus button below its minimum or an empty field clears it.
export function CardioExtras({ set, n }: { set: WorkoutSet; n: number }) {
  const t = useTranslations('workout.cardioExtra')
  return (
    <div className="flex flex-col gap-8">
      <span className="text-label text-ink-3">{t('title')}</span>
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-12 gap-y-8">
        {FIELDS.map((field) => {
          const value = set[field]
          const shown = value === null ? '' : String(value)
          return [
            <span key={`${field}-label`} className="py-4 text-label text-ink-3">
              {t(`${field}.label`)}
            </span>,
            <Stepper
              key={field}
<<<<<<< HEAD
              value={shown}
              editValue={shown}
              inputMode={field === 'inclinePct' ? 'decimal' : 'numeric'}
              label={t(`${field}.input`, { n })}
              unit={t(`${field}.unit`)}
=======
              value={shown === '' ? '—' : shown}
              editValue={shown}
              inputMode={field === 'inclinePct' ? 'decimal' : 'numeric'}
              label={t(`${field}.input`, { n })}
              {...(value === null ? {} : { unit: t(`${field}.unit`) })}
>>>>>>> origin/main
              onEnter={(text) => {
                const typed = parseCardioExtra(field, text)
                if (typed !== undefined)
                  void repositories.workoutSets.update(set.id, { [field]: typed })
              }}
              canDecrease={value !== null}
              decreaseLabel={t(`${field}.down`, { n })}
              increaseLabel={t(`${field}.up`, { n })}
              onStep={(direction) => {
                void workoutSession.adjustSet(set.id, (stored) => ({
                  [field]: stepCardioExtra(field, stored[field], direction),
                }))
              }}
            />,
          ]
        })}
      </div>
    </div>
  )
}
