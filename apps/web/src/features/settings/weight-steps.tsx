'use client'

import {
  nextStepChoice,
  type WeightUnit,
  weightStepFor,
  weightStepSchema,
  weightUnitSchema,
} from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { Fragment, useState } from 'react'

import { weightSteps } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { SegmentedControl } from '@/ui/segmented-control'
import { Stepper } from '@/ui/stepper'

// Equipment loaded in fixed jumps. Bands, bodyweight and "other" keep their
// defaults: their added load rarely follows a rack.
const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'kettlebell'] as const

const loadWeightSteps = () => weightSteps.all()

// A typed step, with a comma read as a decimal point; null for anything the
// row schema would refuse.
function parseStep(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'))
  if (text.trim() === '') return null
  return weightStepSchema.shape.step.safeParse(value).success ? value : null
}

// How much one tap on the workout's weight stepper adds, per equipment and
// unit (M4-09). The stepper here moves along the common steps; any other
// value can be typed. Each change is written at once and synced.
export function WeightSteps() {
  const t = useTranslations('weightSteps')
  const tEquipment = useTranslations('equipment')
  const tWorkout = useTranslations('workout')
  const [unit, setUnit] = useState<WeightUnit>('kg')
  const custom = useLiveQuery(loadWeightSteps)

  return (
    <div className="flex flex-col gap-20">
      <p className="text-body text-ink-2">{t('hint')}</p>
      <SegmentedControl
        label={t('unit')}
        options={weightUnitSchema.options}
        value={unit}
        onChange={setUnit}
        optionLabel={(option) => tWorkout(`unit.${option}`)}
      />
      {/* Prerendered without the rows: a tap before they load would write a
          step from the default ("React" in docs/conventions.md). */}
      {custom !== undefined && (
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-12 gap-y-16 rounded-group bg-surface p-16">
          {EQUIPMENT.map((equipment) => {
            const step = weightStepFor(equipment, unit, custom)
            const fallback = weightStepFor(equipment, unit)
            const name = tEquipment(equipment)
            return (
              <Fragment key={equipment}>
                <span className="flex flex-col text-body text-ink">
                  {name}
                  {step !== fallback && (
                    <span className="num text-label text-ink-3">
                      {t('default', { step: fallback })}
                    </span>
                  )}
                </span>
                <Stepper
                  value={String(step)}
                  editValue={String(step)}
                  inputMode="decimal"
                  unit={tWorkout(`unit.${unit}`)}
                  label={t('label', { equipment: name })}
                  canDecrease={nextStepChoice(step, unit, -1) !== step}
                  decreaseLabel={t('down', { equipment: name })}
                  increaseLabel={t('up', { equipment: name })}
                  onStep={(direction) => {
                    void weightSteps.set(equipment, unit, nextStepChoice(step, unit, direction))
                  }}
                  onEnter={(text) => {
                    const typed = parseStep(text)
                    if (typed !== null) void weightSteps.set(equipment, unit, typed)
                  }}
                />
              </Fragment>
            )
          })}
        </div>
      )}
    </div>
  )
}
