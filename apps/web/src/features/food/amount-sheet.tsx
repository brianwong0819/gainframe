'use client'

import { per100G, portionOf } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { cardRowClass, CardRowContent } from '@/ui/card-row'
import { ChoiceGroup } from '@/ui/choice-group'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { SheetBack } from '@/ui/sheet-back'
import { Stepper } from '@/ui/stepper'

import { FoodForm, type FoodToEdit } from './food-form'
import { fitsMealItem, GRAM_STEP, parseGrams } from './grams'
import type { NewFood } from './new-food-sheet'

export interface FoodAmount {
  // The portion its row shows, whose figures the amount is worked out from.
  food: NewFood
  // The grams of it already in this meal, or null before it is chosen.
  chosenGrams: number | null
  edit: FoodToEdit
}

// How much of a food was eaten (M3-16), opened by a tap on its row on the
// manual screen: the grams, its servings to pick from, and the protein and
// energy they come to. The food itself is edited from the last row, in place.
export function AmountSheet({
  amount,
  onClose,
  onChoose,
  onEdited,
}: {
  amount: FoodAmount | null
  onClose: () => void
  onChoose: (portion: NewFood) => void
  onEdited: (name: string) => void
}) {
  const t = useTranslations('foodSheet')
  const [editing, setEditing] = useState(false)
  const close = () => {
    setEditing(false)
    onClose()
  }
  return (
    <Sheet
      open={amount !== null}
      onClose={close}
      title={editing ? t('title') : (amount?.food.name ?? '')}
      closeLabel={t('close')}
    >
      {amount !== null && editing && (
        <div className="flex flex-col gap-16">
          <SheetBack
            label={t('back')}
            onBack={() => {
              setEditing(false)
            }}
          />
          <FoodForm food={amount.edit} onClose={close} onSaved={onEdited} />
        </div>
      )}
      {amount !== null && (
        // Hidden, not removed, so the way back finds the amount as it was left.
        <div hidden={editing}>
          <AmountForm
            amount={amount}
            onEdit={() => {
              setEditing(true)
            }}
            onChoose={(portion) => {
              onChoose(portion)
              close()
            }}
          />
        </div>
      )}
    </Sheet>
  )
}

function AmountForm({
  amount: { food, chosenGrams, edit },
  onEdit,
  onChoose,
}: {
  amount: FoodAmount
  onEdit: () => void
  onChoose: (portion: NewFood) => void
}) {
  const t = useTranslations('foodSheet')
  const tFood = useTranslations('food')
  const tEstimate = useTranslations('estimate')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const [grams, setGrams] = useState(chosenGrams ?? food.grams)
  const portion = portionOf(per100G(food), grams)
  const change = (next: (current: number) => number | null) => {
    setGrams((current) => {
      const value = next(current)
      return value !== null && fitsMealItem(portionOf(per100G(food), value)) ? value : current
    })
  }
  const { servings } = edit
  const picked = servings.findIndex((serving) => serving.grams === grams)
  // One serving without a name that is already the row's portion offers nothing to pick.
  const offersServings = servings.some(
    (serving) => serving.label !== null || serving.grams !== food.grams,
  )
  const figure = (label: string, value: number, unit: string, colour: string) => (
    <p className="flex flex-col">
      <span className="text-label text-ink-3">{label}</span>
      <span className="flex items-baseline gap-4">
        <span className={`num text-title ${colour}`}>{whole.format(value)}</span>
        <span className="text-label text-ink-2">{unit}</span>
      </span>
    </p>
  )
  return (
    <div className="flex flex-col gap-20">
      <div className="flex gap-28" aria-live="polite">
        {figure(tEstimate('proteinLabel'), portion.proteinG, tFood('unitG'), 'text-accent')}
        {figure(tEstimate('kcalLabel'), portion.kcal, tEstimate('unitKcal'), 'text-ink')}
      </div>
      <Stepper
        value={whole.format(grams)}
        editValue={String(Math.round(grams * 10) / 10)}
        inputMode="decimal"
        label={tFood('gramsOf', { name: food.name })}
        unit={tFood('unitG')}
        canDecrease={grams > GRAM_STEP}
        decreaseLabel={tFood('gramsDown', { name: food.name })}
        increaseLabel={tFood('gramsUp', { name: food.name })}
        onStep={(direction) => {
          change((current) => current + direction * GRAM_STEP)
        }}
        onEnter={(text) => {
          change(() => parseGrams(text))
        }}
      />
      {offersServings && (
        <ChoiceGroup
          label={t('pickServing')}
          options={servings.map((_, index) => String(index))}
          value={picked === -1 ? null : String(picked)}
          onChange={(index) => {
            change(() => servings[Number(index)]?.grams ?? null)
          }}
          optionLabel={(index) => {
            const serving = servings[Number(index)]
            const size = tFood('grams', { value: whole.format(serving?.grams ?? 0) })
            return serving?.label ? `${serving.label} · ${size}` : size
          }}
          chips
        />
      )}
      <Pressable
        onClick={() => {
          const label = servings[picked]?.label
          onChoose({ name: food.name, ...portion, ...(label && { serving: label }) })
        }}
        className="rounded-full bg-accent px-16 py-12 text-body font-semibold text-accent-ink"
      >
        {chosenGrams === null ? t('add') : t('update')}
      </Pressable>
      <Pressable onClick={onEdit} className={cardRowClass}>
        <CardRowContent title={t('title')}>
          <span className="text-label text-ink-3">{t('editHint')}</span>
        </CardRowContent>
      </Pressable>
    </div>
  )
}
