'use client'

import {
  type EstimateAiRaw,
  estimateAiRawSchema,
  type LocalDate,
  type MealItem,
  mealItemSchema,
  mealTypeSchema,
  scalePortion,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { SEPARATOR } from '@/i18n/keep-together'
import { db, repositories } from '@/db/client'
import { logMealAgain, type MealWithItems, moveMeal, stepGrams } from '@/db/food'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Button } from '@/ui/button'
import { ChoiceGroup } from '@/ui/choice-group'
import { ConfirmButton } from '@/ui/confirm-button'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { Stepper } from '@/ui/stepper'
import { useNumberField } from '@/ui/use-number-field'
import { SwipeRow } from '@/ui/swipe-row'
import { UnfoldRow, UnfoldRows } from '@/ui/unfold'

import { formatTime } from '../history/dates'
import { AiConfidence } from './ai-confidence'
import { GRAM_STEP, parseGrams } from './grams'
import { MealDayRow } from './meal-day-row'
import { Group } from '@/ui/group'

// A typed protein or energy figure, or null for anything the schema rejects.
function parseNutrient(text: string, field: 'proteinG' | 'kcal'): number | null {
  const value = Number(text.trim().replace(',', '.'))
  if (text.trim() === '') return null
  return mealItemSchema.shape[field].safeParse(value).success ? value : null
}

// Protein or energy as typed text: one decimal at most, no grouping.
const editText = (value: number) => String(Math.round(value * 10) / 10)

interface NutrientFieldProps {
  label: string
  accessibleName: string
  unit: string
  value: string
  editValue: string
  inputMode: 'decimal' | 'numeric'
  onEnter: (text: string) => void
}

// A figure of an item the user can correct, e.g. from the dish's label. Like
// the stepper's number, the typed text is sent on blur or Enter.
function NutrientField(props: NutrientFieldProps) {
  const field = useNumberField(props)
  return (
    <label className="flex min-w-0 flex-col gap-4">
      <span className="text-label text-ink-3">{props.label}</span>
      <span className="flex items-baseline gap-4 rounded-ctl bg-sunk px-16 py-12">
        <input
          aria-label={props.accessibleName}
          inputMode={props.inputMode}
          enterKeyHint="done"
          autoComplete="off"
          {...field}
          className="num w-full min-w-0 bg-transparent text-input text-ink"
        />
        <span className="text-label text-ink-3">{props.unit}</span>
      </span>
    </label>
  )
}

// A new portion keeps the food: protein and energy scale with the grams.
function setGrams(item: MealItem, grams: number) {
  void repositories.mealItems.update(item.id, scalePortion(item, grams))
}

const mealTitle = ({ meal, items }: MealWithItems) => meal.name ?? items[0]?.name ?? ''

// The model's estimate stored with an AI item, or null for any other item and
// for an estimate saved in a shape this version cannot read.
function estimateOf(item: MealItem): EstimateAiRaw | null {
  if (item.source !== 'ai') return null
  const estimate = estimateAiRawSchema.safeParse(item.aiRaw)
  return estimate.success ? estimate.data : null
}

// A day's meals, newest first, with the AI source tag on estimated meals. A tap
// opens the meal's sheet, where its type, each item's grams, protein and energy,
// and its items can be changed, and an estimated item shows what the model saw,
// its confidence and its own grams; a swipe left deletes the meal, and the sheet
// offers the same delete for those who cannot swipe. The sheet's "Log again
// today" logs the same items now, under the meal's type (M4-12). The sheet
// also moves the meal to another day (M3-19).
export function MealList({
  meals,
  onLoggedAgain,
  onMoved,
}: {
  meals: MealWithItems[]
  onLoggedAgain: (mealId: string, name: string) => void
  /** The meal counts for `day` now; `undo` puts it back where it was. */
  onMoved: (day: LocalDate, undo: () => void) => void
}) {
  const t = useTranslations('food')
  const tEstimate = useTranslations('estimate')
  const tDescribe = useTranslations('describe')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const tenths = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const [swipedId, setSwipedId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const opened = meals.find(({ meal }) => meal.id === openId)
  // The meal-level choices of an estimate, the same on each of its items.
  const openedEstimate = opened?.items.map(estimateOf).find((estimate) => estimate !== null)
  const remove = (mealId: string) => {
    setSwipedId(null)
    setSheetOpen(false)
    void repositories.meals.remove(mealId)
  }
  const logAgain = (entry: MealWithItems) => {
    setSheetOpen(false)
    void logMealAgain(db, repositories, entry, new Date().toISOString(), deviceTimeZone()).then(
      (meal) => {
        onLoggedAgain(meal.id, mealTitle(entry))
      },
    )
  }
  const move = (meal: MealWithItems['meal'], day: LocalDate) => {
    setSheetOpen(false)
    const { id, eatenAt, localDate } = meal
    void moveMeal(repositories, meal, day, deviceTimeZone(), new Date().toISOString()).then(() => {
      onMoved(day, () => {
        void repositories.meals.update(id, { eatenAt, localDate })
      })
    })
  }
  return (
    <Group heading={t('meals')}>
      <ol className="-mb-8 flex flex-col">
        <UnfoldRows>
          {meals.map((entry) => {
            const { meal, items, totals } = entry
            const foods = items.map((item) => item.name).join(SEPARATOR)
            return (
              <UnfoldRow key={meal.id}>
                <div className="pb-8">
                  <SwipeRow
                    open={swipedId === meal.id}
                    onOpenChange={(open) => {
                      setSwipedId(open ? meal.id : null)
                    }}
                    actionLabel={t('delete')}
                    onAction={() => {
                      remove(meal.id)
                    }}
                  >
                    <Pressable
                      onClick={() => {
                        setSwipedId(null)
                        setOpenId(meal.id)
                        setSheetOpen(true)
                      }}
                      className="flex w-full items-center justify-between gap-12 bg-surface p-16 text-left"
                    >
                      <span className="flex min-w-0 flex-col gap-4">
                        <span className="num text-label text-ink-3">
                          {formatTime(meal.eatenAt, locale)} · {t(`mealType.${meal.mealType}`)}
                          {items.some((item) => item.source === 'ai') && (
                            <>
                              {' · '}
                              <span className="text-accent">{tEstimate('aiTag')}</span>
                            </>
                          )}
                        </span>
                        {/* A meal without a name of its own reads as its foods, once. */}
                        <span className="truncate text-body text-ink">{meal.name ?? foods}</span>
                        {meal.name !== null && items.length > 1 && (
                          <span className="truncate text-label text-ink-2">{foods}</span>
                        )}
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-4">
                        <span className="text-body text-ink-2">
                          {t.rich('proteinRich', {
                            value: whole.format(totals.proteinG),
                            figure: (chunks) => <span className="num text-accent">{chunks}</span>,
                          })}
                        </span>
                        <span className="num text-label text-ink-3">
                          {t('kcalShort', { value: whole.format(totals.kcal) })}
                        </span>
                      </span>
                    </Pressable>
                  </SwipeRow>
                </div>
              </UnfoldRow>
            )
          })}
        </UnfoldRows>
      </ol>
      <Sheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false)
        }}
        title={opened === undefined ? '' : mealTitle(opened)}
        closeLabel={t('close')}
      >
        {opened !== undefined && (
          <div className="flex flex-col gap-16">
            <p className="num text-label text-ink-3">
              {formatTime(opened.meal.eatenAt, locale)} · {t(`mealType.${opened.meal.mealType}`)}
            </p>
            <ChoiceGroup
              label={t('mealTypeLabel')}
              options={mealTypeSchema.options}
              value={opened.meal.mealType}
              onChange={(mealType) => {
                void repositories.meals.update(opened.meal.id, { mealType })
              }}
              optionLabel={(option) => t(`mealType.${option}`)}
            />
            <MealDayRow
              key={opened.meal.id}
              meal={opened.meal}
              onMove={(day) => {
                move(opened.meal, day)
              }}
            />
            <ul className="flex flex-col gap-16">
              {opened.items.map((item) => {
                const estimate = estimateOf(item)
                return (
                  <li key={item.id} className="flex flex-col gap-8">
                    <span className="flex min-w-0 flex-col gap-4">
                      <span className="truncate text-body text-ink">{item.name}</span>
                      {estimate !== null && (
                        <>
                          <AiConfidence confidence={estimate.confidence} />
                          <span className="text-label text-ink-3">
                            {tEstimate('seen', { seen: estimate.seen })}
                            {Math.round(estimate.grams) !== Math.round(item.grams) &&
                              ` · ${t('aiGrams', { grams: whole.format(estimate.grams) })}`}
                          </span>
                        </>
                      )}
                    </span>
                    <div className="flex items-center gap-8">
                      <div className="min-w-0 flex-1">
                        <Stepper
                          value={whole.format(item.grams)}
                          editValue={String(item.grams)}
                          inputMode="decimal"
                          label={t('gramsOf', { name: item.name })}
                          unit="g"
                          onEnter={(text) => {
                            const grams = parseGrams(text)
                            if (grams !== null) setGrams(item, grams)
                          }}
                          canDecrease={item.grams > GRAM_STEP}
                          decreaseLabel={t('gramsDown', { name: item.name })}
                          increaseLabel={t('gramsUp', { name: item.name })}
                          onStep={(direction) => {
                            void stepGrams(db, repositories, item.id, direction * GRAM_STEP)
                          }}
                        />
                      </div>
                      <Button
                        kind="delete"
                        size="small"
                        onClick={() => {
                          if (opened.items.length === 1) remove(opened.meal.id)
                          else void repositories.mealItems.remove(item.id)
                        }}
                        className="shrink-0"
                      >
                        {t('removeItem')}
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-8">
                      <NutrientField
                        label={t('proteinLabel')}
                        accessibleName={t('proteinOf', { name: item.name })}
                        unit="g"
                        value={tenths.format(item.proteinG)}
                        editValue={editText(item.proteinG)}
                        inputMode="decimal"
                        onEnter={(text) => {
                          const proteinG = parseNutrient(text, 'proteinG')
                          if (proteinG !== null)
                            void repositories.mealItems.update(item.id, { proteinG })
                        }}
                      />
                      <NutrientField
                        label={t('kcalLabel')}
                        accessibleName={t('kcalOf', { name: item.name })}
                        unit="kcal"
                        value={whole.format(item.kcal)}
                        editValue={editText(item.kcal)}
                        inputMode="decimal"
                        onEnter={(text) => {
                          const kcal = parseNutrient(text, 'kcal')
                          if (kcal !== null) void repositories.mealItems.update(item.id, { kcal })
                        }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
            {openedEstimate !== undefined && (
              <div className="flex flex-col gap-4 text-label text-ink-3">
                <p>
                  {t('oilSauceWas', {
                    choice: tEstimate(`oilSauceChoice.${openedEstimate.oilSauce}`),
                  })}
                </p>
                {openedEstimate.assumptions !== undefined &&
                  openedEstimate.assumptions !== null && (
                    <p>{tDescribe('assumed', { assumptions: openedEstimate.assumptions })}</p>
                  )}
              </div>
            )}
            <Button
              kind="second"
              size="small"
              onClick={() => {
                logAgain(opened)
              }}
              className="self-start"
            >
              {t('logAgain')}
            </Button>
            <ConfirmButton
              label={t('deleteMeal')}
              confirmLabel={t('deleteMealConfirm')}
              onConfirm={() => {
                remove(opened.meal.id)
              }}
            />
          </div>
        )}
      </Sheet>
    </Group>
  )
}
