'use client'

import {
  availablePlates,
  displayWeight,
  domainConfig,
  exerciseBar,
  exerciseBarSchema,
  platesPerSide,
  stepToGrid,
  type WeightUnit,
  weightStepFor,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { barWeights, weightSteps } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { Chevron } from '@/ui/chevron'
import { ChoiceGroup } from '@/ui/choice-group'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { Stepper } from '@/ui/stepper'

import { exerciseName } from '../exercises/library'
import { parseDecimal } from './entry'
import type { ExerciseInfo } from './exercise-info'

// The bars set by hand and the weight steps. The workout reads them once: a row
// that read them itself showed "bar not set" for a moment in every new panel.
const loadBarSettings = async () => {
  const [bars, steps] = await Promise.all([barWeights.all(), weightSteps.all()])
  return { bars, steps }
}

export type BarSettings = Awaited<ReturnType<typeof loadBarSettings>>

/** Undefined while loading. */
export const useBarSettings = () => useLiveQuery(loadBarSettings)

const barSchema = exerciseBarSchema.shape.barWeight
const BAR_MAX = barSchema.maxValue ?? 0

// "2×20 + 5 + 2.5": plates of one size are counted, so a heavy set stays on one
// line of the narrowest phone.
function platesText(perSide: readonly number[]): string {
  return [...new Set(perSide)]
    .map((plate) => {
      const count = perSide.filter((other) => other === plate).length
      return count === 1 ? String(plate) : `${String(count)}×${String(plate)}`
    })
    .join(' + ')
}

// What to load on each side of the bar for the set in the panel (M1-18), in
// the grid of the set's steppers. A tap opens the bar's weight. Nothing for an
// exercise without plates on two sides.
export function PlateRow({
  exerciseId,
  exercise,
  weightKg,
  unit,
  settings,
}: {
  exerciseId: string
  exercise: ExerciseInfo
  weightKg: number
  unit: WeightUnit
  settings: BarSettings | undefined
}) {
  const t = useTranslations('plates')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const usual = exerciseBar(exerciseId, exercise, unit, { kg: {}, lb: {} })
  if (usual === null) return null

  const bar = settings && exerciseBar(exerciseId, exercise, unit, settings.bars)?.weight
  const plates = availablePlates(unit, weightStepFor('barbell', unit, settings?.steps))
  const unitName = tWorkout(`unit.${unit}`)

  function loadText(barWeight: number): string {
    const load = platesPerSide(displayWeight(weightKg, unit), barWeight, plates)
    switch (load.kind) {
      case 'exact':
        return load.perSide.length === 0 ? t('emptyBar') : platesText(load.perSide)
      case 'belowBar':
        return t('belowBar')
      case 'between':
        return t('between', { below: load.below, above: load.above })
    }
  }

  return (
    <>
      {/* The row keeps its height while the settings load, so the panel does not
          move when a set is completed. */}
      <Pressable
        onClick={() => {
          setOpen(true)
        }}
        disabled={settings === undefined}
        className="tap-area col-span-2 grid grid-cols-subgrid items-center py-4 text-start"
      >
        <span className="flex flex-col text-label text-ink-3">
          {t('perSide')}
          <span className={`num flex items-center ${bar === undefined ? 'invisible' : ''}`}>
            {typeof bar === 'number' ? t('bar', { weight: bar }) : t('barUnset')}
            <Chevron direction="right" />
          </span>
        </span>
        <span className="num text-center text-body font-semibold text-ink">
          {typeof bar === 'number' && loadText(bar)}
          {bar === null && <span className="font-normal text-ink-2">{t('setBar')}</span>}
        </span>
      </Pressable>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false)
        }}
        closeLabel={tWorkout('close')}
        title={t('sheetTitle', { name: exerciseName(exercise, locale) })}
      >
        <div className="flex flex-col gap-20">
          <p className="text-body text-ink-2">{t('sheetHint')}</p>
          <ChoiceGroup
            chips
            label={t('common', { unit: unitName })}
            options={domainConfig.bars.choices[unit].map(String)}
            value={String(bar ?? '')}
            onChange={(choice) => {
              void barWeights.set(exerciseId, unit, () => Number(choice))
            }}
            optionLabel={(choice) => choice}
          />
          <Stepper
            value={String(bar ?? '')}
            editValue={String(bar ?? '')}
            inputMode="decimal"
            unit={unitName}
            label={t('barLabel')}
            canDecrease={typeof bar === 'number' && bar > 0}
            decreaseLabel={t('barDown')}
            increaseLabel={t('barUp')}
            onStep={(direction) => {
              void barWeights.set(exerciseId, unit, (stored) =>
                Math.min(
                  BAR_MAX,
                  stepToGrid(stored ?? usual.weight ?? 0, domainConfig.bars.step[unit], direction),
                ),
              )
            }}
            onEnter={(text) => {
              // An emptied field keeps the weight; 0 is a choice of its own.
              const typed = text.trim() === '' ? null : parseDecimal(text, BAR_MAX)
              if (typed !== null) void barWeights.set(exerciseId, unit, () => typed)
            }}
          />
          <p className="text-label text-ink-3">
            {t('platesUsed', { plates: plates.join(t('separator')), unit: unitName })}
          </p>
        </div>
      </Sheet>
    </>
  )
}
