'use client'

import {
  domainConfig,
  foodKey,
  type LibraryFood,
  per100G,
  searchFoods,
  searchPastFoods,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { db, repositories } from '@/db/client'
import { knownFoods, saveFood } from '@/db/food'
import { useLiveQuery } from '@/db/use-live-query'
import { Button } from '@/ui/button'
import { Pressable } from '@/ui/pressable'
import { SearchField } from '@/ui/search-field'
import { Sheet } from '@/ui/sheet'

import type { AddedSource } from './estimate-rows'
import { libraryPortion, librarySource } from './library-portion'
import { type NewFood, NewFoodSheet } from './new-food-sheet'

const readFoods = () => knownFoods(db, 'frequent')

// The sheet that adds a food the estimate missed ("Confirm screen" in
// docs/design/food.md): the foods the user logs most until something is typed,
// then their foods and the food table by name. One tap adds the usual portion
// and closes the sheet; a food in neither is typed from its label.
export function AddFoodSheet({
  open,
  library,
  tableLoaded,
  listed,
  onClose,
  onAdd,
}: {
  open: boolean
  library: readonly LibraryFood[]
  tableLoaded: boolean
  // Names already in the meal, not offered again before a search.
  listed: readonly string[]
  onClose: () => void
  onAdd: (food: NewFood, source: AddedSource) => void
}) {
  const t = useTranslations('manual')
  const tEstimate = useTranslations('estimate')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const past = useLiveQuery(readFoods)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const typed = foodKey(query)
  const matches = typed === '' ? [] : searchFoods(library, query, domainConfig.foodTableResults)
  // A food saved under a past food's name is listed once, as the saved food.
  const hidden = new Set(
    typed === '' ? listed.map(foodKey) : matches.map(({ name }) => foodKey(name)),
  )
  const pastFoods = searchPastFoods(past ?? [], query).filter(
    ({ name }) => !hidden.has(foodKey(name)),
  )
  const choices: { key: string; food: NewFood; source: AddedSource }[] = [
    ...pastFoods
      .slice(0, domainConfig.frequentFoods)
      .map((food) => ({ key: `past ${food.name}`, food, source: 'frequent' as const })),
    ...matches.map((food) => ({
      key: food.key,
      food: libraryPortion(food),
      source: librarySource(food),
    })),
  ]
  const add = (food: NewFood, source: AddedSource) => {
    onAdd(food, source)
    setQuery('')
  }

  return (
    <>
      <Sheet
        open={open && !creating}
        onClose={onClose}
        title={tEstimate('addFood')}
        closeLabel={t('close')}
        fullHeight
      >
        <div className="flex flex-col gap-16">
          <SearchField
            value={query}
            onChange={setQuery}
            label={t('searchLabel')}
            placeholder={t('search')}
            ground="bg-sunk"
          />
          {choices.length > 0 && (
            <section className="flex flex-col gap-4">
              {typed === '' && <h3 className="text-label text-ink-3">{t('frequent')}</h3>}
              <ul className="flex flex-col divide-y divide-line">
                {choices.map(({ key, food, source }) => {
                  const portion = {
                    grams: whole.format(food.grams),
                    protein: whole.format(food.proteinG),
                    kcal: whole.format(food.kcal),
                  }
                  return (
                    <li key={key}>
                      <Pressable
                        onClick={() => {
                          add(food, source)
                        }}
                        className="flex w-full flex-col items-start py-12 text-left"
                      >
                        <span className="text-body text-ink">{food.name}</span>
                        <span className="num text-label text-ink-3">
                          {food.serving === undefined
                            ? t('portion', portion)
                            : t('servingPortion', { ...portion, serving: food.serving })}
                        </span>
                      </Pressable>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          {typed === '' && past?.length === 0 && (
            <p className="text-body text-ink-2">{tEstimate('addFoodHint')}</p>
          )}
          {typed !== '' && tableLoaded && choices.length === 0 && (
            <>
              <p className="text-body text-ink-2">{t('noMatch')}</p>
              <Button
                kind="second"
                onClick={() => {
                  setCreating(true)
                }}
              >
                {t('newFood')}
              </Button>
            </>
          )}
        </div>
      </Sheet>
      <NewFoodSheet
        open={open && creating}
        onClose={() => {
          setCreating(false)
        }}
        onAdd={(food) => {
          setCreating(false)
          add(food, 'manual')
          void saveFood(
            db,
            repositories,
            { id: null, tableId: null },
            { name: food.name, ...per100G(food), servings: [{ label: null, grams: food.grams }] },
          )
        }}
      />
    </>
  )
}
