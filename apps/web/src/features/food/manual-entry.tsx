'use client'

import {
  foodKey,
  foodLibrary,
  type FoodTableEntry,
  type LibraryFood,
  type MealItemSource,
  mealTimeOn,
  type MealType,
  mealTypeAt,
  mealTypeSchema,
  type PastFood,
  per100G,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useEffect, useState } from 'react'

import { db, repositories } from '@/db/client'
import { knownFoods, logMeal, saveFood, savedFoods } from '@/db/food'
import { useLiveQuery } from '@/db/use-live-query'
import { useAiAccess } from '@/features/ai-access/use-ai-access'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Button } from '@/ui/button'
import { ChoiceGroup } from '@/ui/choice-group'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { SearchField } from '@/ui/search-field'
import { useHydrated } from '@/ui/use-hydrated'
import { useOpenPage } from '@/ui/use-open-page'

import { AmountSheet, type FoodAmount } from './amount-sheet'
import { setPendingText } from './describe'
import type { FoodToEdit } from './food-form'
import { loadFoodTable } from './food-table'
import { browseLists, libraryByName, searchLists } from './food-lists'
import { FoodRow } from './food-row'
import { fitsMealItem } from './grams'
import { libraryPortion, librarySource } from './library-portion'
import { dayHash, LogDayNote, useLogDay } from './log-day'
import { type NewFood, NewFoodSheet, NoFoodFound } from './new-food-sheet'
import { PageHeader } from '@/ui/page-header'
import { Group } from '@/ui/group'

// `food` is one portion, and `count` how many of it were eaten.
interface Pick {
  food: NewFood
  count: number
  source: MealItemSource
}

const readFoods = () => knownFoods(db, 'frequent')
const readSaved = () => savedFoods(db)
const timesPortion = (food: NewFood, count: number) => ({
  grams: food.grams * count,
  proteinG: food.proteinG * count,
  kcal: food.kcal * count,
})

const toEdit = (food: LibraryFood): FoodToEdit => ({
  ...food,
  target: { id: food.foodId, tableId: food.tableId },
})

// A food known only from logged meals, edited as a new own food of that name.
const pastToEdit = (food: NewFood): FoodToEdit => ({
  origin: 'past',
  target: { id: null, tableId: null },
  source: null,
  name: food.name,
  ...per100G(food),
  servings: [{ label: null, grams: food.grams }],
})

// The manual screen (/food/add): the user's saved foods and edits, the
// frequent and recent lists (before any of these exist, everyday foods for the
// meal), and for a search the bundled food table's matches, chosen with plus and
// minus in portions. A tap on a food opens the sheet that
// takes how much of it was eaten (M3-16) and leads to editing the food (M3-12);
// a new food typed from a label is saved to the library. The meal is written
// when it is saved.
export function ManualEntry() {
  const t = useTranslations('manual')
  const tDescribe = useTranslations('describe')
  const aiAccess = useAiAccess()
  const tEstimate = useTranslations('estimate')
  const tFood = useTranslations('food')
  const locale = useLocale()
  const openPage = useOpenPage()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  // The lists as they were at the tap on save: the new meal would change them
  // for a moment before the Food tab opens.
  const [held, setHeld] = useState<PastFood[] | null>(null)
  const readNow = useLiveQuery(readFoods)
  const foods = held ?? readNow
  const saved = useLiveQuery(readSaved)
  const [measuring, setMeasuring] = useState<(FoodAmount & { source: MealItemSource }) | null>(null)
  const [mealType, setMealType] = useState<MealType>(() => mealTypeAt(new Date().getHours()))
  // The prerendered page was built at another hour, so it shows no meal type as picked.
  const hydrated = useHydrated()
  const logDay = useLogDay()
  const [query, setQuery] = useState('')
  const [picks, setPicks] = useState<Map<string, Pick>>(new Map())
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [table, setTable] = useState<readonly FoodTableEntry[] | null>(null)
  // Before the user has a food of their own, the list starts from everyday ones.
  const noFoods = foods?.length === 0 && saved?.length === 0
  // The table is a large chunk: it loads for a search, to show the user's edits
  // of its entries, or for the everyday foods.
  const needsTable =
    query.trim() !== '' || noFoods || (saved ?? []).some((food) => food.tableId !== null)
  useEffect(() => {
    if (!needsTable || table !== null) return
    let current = true
    void loadFoodTable().then((entries) => {
      if (current) setTable(entries)
    })
    return () => {
      current = false
    }
  }, [needsTable, table])

  const change = (food: NewFood, source: MealItemSource, delta: number) => {
    setPicks((current) => {
      const next = new Map(current)
      const count = (current.get(foodKey(food.name))?.count ?? 0) + delta
      if (count <= 0) next.delete(foodKey(food.name))
      else if (!fitsMealItem(timesPortion(food, count))) return current
      else next.set(foodKey(food.name), { food, count, source })
      return next
    })
  }
  const chosen = [...picks.values()]
  const proteinG = chosen.reduce((sum, pick) => sum + pick.food.proteinG * pick.count, 0)
  const save = async () => {
    setHeld(foods ?? [])
    await logMeal(db, repositories, {
      eatenAt:
        logDay === null || logDay === undefined
          ? new Date().toISOString()
          : mealTimeOn(logDay, mealType, deviceTimeZone(), new Date().toISOString()),
      timeZone: deviceTimeZone(),
      mealType,
      items: chosen.map(({ food, count, source }) => ({
        name: food.name,
        ...timesPortion(food, count),
        source,
        aiRaw: null,
      })),
    })
    openPage(`/food${dayHash(logDay)}`)
  }

  const row = (usual: NewFood, source: MealItemSource, edit: FoodToEdit) => {
    const pick = picks.get(foodKey(usual.name))
    // Once chosen, the row shows the portion that was chosen.
    const food = pick?.food ?? usual
    const count = pick?.count ?? 0
    return (
      <FoodRow
        key={foodKey(food.name)}
        food={food}
        count={count}
        edited={edit.origin === 'edited'}
        onMeasure={() => {
          setMeasuring({
            food,
            chosenGrams: count > 0 ? food.grams * count : null,
            edit,
            source,
          })
        }}
        onChange={(delta) => {
          change(food, source, delta)
        }}
      />
    )
  }

  const library = foodLibrary(table ?? [], saved ?? [], locale === 'zh' ? 'zh' : 'en')
  const byName = libraryByName(library)
  const editOf = (food: NewFood) => {
    const known = byName.get(foodKey(food.name))
    return known === undefined ? pastToEdit(food) : toEdit(known)
  }
  const past = foods ?? []
  const browse = browseLists({ library, past, mealType, noFoods, picks: chosen })
  // Null while nothing is searched for.
  const found = query.trim() === '' ? null : searchLists(library, past, query)
  const section = (title: string, rows: ReactNode[]) =>
    rows.length > 0 && (
      <Group heading={title}>
        <ul className="flex flex-col rounded-group bg-surface px-16 py-8">{rows}</ul>
      </Group>
    )
  const libraryRows = (entries: LibraryFood[]) =>
    entries.map((food) => row(libraryPortion(food), librarySource(food), toEdit(food)))
  const pastRows = (entries: PastFood[]) =>
    entries.map((food) => row(food, 'frequent', editOf(food)))

  return (
    <div className="flex flex-1 flex-col gap-20">
      <PageHeader title={t('title')}>
        <LogDayNote day={logDay} />
      </PageHeader>
      <ChoiceGroup
        label={t('mealType')}
        options={mealTypeSchema.options}
        value={hydrated ? mealType : null}
        onChange={setMealType}
        optionLabel={(option) => tFood(`mealType.${option}`)}
      />
      {foods !== undefined && aiAccess !== undefined && (
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            label={t('searchLabel')}
            placeholder={t('search')}
            ground="bg-surface"
          />
          {/* A food the lists lack is described in a sentence for the AI (M3-10),
              offered only with AI access; the search text is the start of the
              description. */}
          {aiAccess.state === 'allowed' && (
            <Pressable
              opensPage
              onClick={() => {
                setPendingText(query.trim())
                openPage(`/food/describe${dayHash(logDay)}`)
              }}
              className="flex items-center justify-between gap-12 rounded-group bg-surface px-16 py-12 text-left"
            >
              <span className="flex flex-col">
                <span className="text-body text-ink">
                  <span className="text-label text-accent">{tEstimate('aiTag')}</span>{' '}
                  {tDescribe('entry')}
                </span>
                <span className="text-label text-ink-3">{tDescribe('entryHint')}</span>
              </span>
              <span className="text-ink-3">
                <Chevron direction="right" />
              </span>
            </Pressable>
          )}
          {noFoods && found === null && <p className="text-body text-ink-2">{t('noFoods')}</p>}
          {found !== null ? (
            <>
              {section(t('results'), [...libraryRows(found.mine), ...pastRows(found.logged)])}
              {section(t('table'), libraryRows(found.table))}
            </>
          ) : (
            <>
              {section(t('mine'), libraryRows(browse.mine))}
              {section(
                t('table'),
                browse.chosen.map((pick) => row(pick.food, 'table', editOf(pick.food))),
              )}
              {section(t('starters'), libraryRows(browse.starters))}
              {section(t('frequent'), pastRows(browse.frequent))}
              {section(t('recent'), pastRows(browse.recent))}
            </>
          )}
          {found !== null &&
            table !== null &&
            Object.values(found).every((list) => list.length === 0) && (
              <NoFoodFound
                query={query}
                onCreate={(name) => {
                  setNewName(name)
                  setCreating(true)
                }}
              />
            )}
        </>
      )}
      {/* The dock writes, so it renders only once the foods have loaded (L-028). */}
      {foods !== undefined && (
        <div className="screen-dock-band mt-auto flex gap-8">
          <Button
            kind="second"
            onClick={() => {
              setCreating(true)
            }}
          >
            {t('newFood')}
          </Button>
          <Button
            kind="main"
            opensPage
            disabled={chosen.length === 0 || held !== null}
            onClick={() => {
              void save()
            }}
            className="@container min-w-0 flex-1 truncate"
          >
            {chosen.length === 0
              ? t('chooseFirst')
              : t.rich('save', {
                  meal: tFood(`mealType.${mealType}`),
                  count: chosen.length,
                  protein: whole.format(proteinG),
                  // Left out where the button is too narrow for it, so the
                  // protein still shows.
                  items: (chunks) => <span className="@max-[15rem]:hidden">{chunks}</span>,
                })}
          </Button>
        </div>
      )}
      <NewFoodSheet
        open={creating}
        name={newName}
        onName={setNewName}
        onClose={() => {
          setCreating(false)
        }}
        onAdd={(food) => {
          setCreating(false)
          setNewName('')
          change(food, 'manual', 1)
          void saveFood(
            db,
            repositories,
            { id: null, tableId: null },
            { name: food.name, ...per100G(food), servings: [{ label: null, grams: food.grams }] },
          )
        }}
      />
      <AmountSheet
        amount={measuring}
        onClose={() => {
          setMeasuring(null)
        }}
        onChoose={(food) => {
          if (measuring === null || food.grams === measuring.chosenGrams) return
          const { source } = measuring
          setPicks((current) =>
            new Map(current).set(foodKey(food.name), { food, count: 1, source }),
          )
        }}
        onEdited={(name) => {
          setPicks((current) => {
            const next = new Map(current)
            next.delete(foodKey(name))
            return next
          })
        }}
      />
    </div>
  )
}
