'use client'

import {
  domainConfig,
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
  searchFoods,
  searchPastFoods,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useEffect, useState } from 'react'

import { db, repositories } from '@/db/client'
import { knownFoods, logMeal, saveFood, savedFoods } from '@/db/food'
import { useLiveQuery } from '@/db/use-live-query'
import { keepTogether } from '@/i18n/keep-together'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Button } from '@/ui/button'
import { ChoiceGroup } from '@/ui/choice-group'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { RollingNumber } from '@/ui/rolling-number'
import { SearchField } from '@/ui/search-field'
import { useHydrated } from '@/ui/use-hydrated'
import { useOpenPage } from '@/ui/use-open-page'

import { useAiAccess } from './ai-access'
import { AmountSheet, type FoodAmount } from './amount-sheet'
import { setPendingText } from './describe'
import type { FoodToEdit } from './food-form'
import { loadFoodTable } from './food-table'
import { fitsMealItem } from './grams'
import { libraryPortion, librarySource, nameKey } from './library-portion'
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

function Sign({ plus }: { plus: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-16 fill-none stroke-current"
      strokeWidth={1.75}
      strokeLinecap="round"
    >
      <path d={plus ? 'M6 12h12M12 6v12' : 'M6 12h12'} />
    </svg>
  )
}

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
      const count = (current.get(nameKey(food.name))?.count ?? 0) + delta
      if (count <= 0) next.delete(nameKey(food.name))
      else if (!fitsMealItem(timesPortion(food, count))) return current
      else next.set(nameKey(food.name), { food, count, source })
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
    const pick = picks.get(nameKey(usual.name))
    const count = pick?.count ?? 0
    // Once chosen, the row shows the portion that was chosen.
    const food = pick?.food ?? usual
    const portion = {
      grams: whole.format(food.grams),
      protein: whole.format(food.proteinG),
      kcal: whole.format(food.kcal),
    }
    return (
      <li key={nameKey(food.name)} className="flex items-center justify-between gap-8 py-8">
        <Pressable
          aria-label={t('amount', {
            name: food.name,
            portion:
              food.serving === undefined
                ? t('portion', portion)
                : t('servingPortion', { ...portion, serving: food.serving }),
          })}
          onClick={() => {
            setMeasuring({
              food,
              chosenGrams: count > 0 ? food.grams * count : null,
              edit,
              source,
            })
          }}
          className="tap-area flex min-w-0 flex-1 flex-col items-start text-left"
        >
          <span className="flex max-w-full items-center gap-8">
            <span className="line-clamp-2 min-w-0 text-body text-ink">{food.name}</span>
            {edit.origin === 'edited' && (
              <span className="shrink-0 text-label text-ink-3">{t('edited')}</span>
            )}
          </span>
          <span className="text-label break-keep text-ink-3">
            {keepTogether(
              food.serving === undefined
                ? t('portion', portion)
                : t('servingPortion', { ...portion, serving: food.serving }),
            )}
          </span>
        </Pressable>
        {/* The minus and the count keep their room before the first tap, so
            that tap does not narrow the text and grow the row. */}
        <span className="-mr-4 flex shrink-0 items-center">
          {count > 0 ? (
            <>
              <Pressable
                aria-label={t('less', { name: food.name })}
                onClick={() => {
                  change(food, source, -1)
                }}
                className="animate-appear p-4 text-ink"
              >
                <span className="flex size-40 items-center justify-center rounded-full bg-sunk">
                  <Sign plus={false} />
                </span>
              </Pressable>
              <span className="sr-only" aria-live="polite">
                {count}
              </span>
              <span
                aria-hidden
                className="num flex w-16 animate-appear justify-center text-body text-ink"
              >
                <RollingNumber value={String(count)} />
              </span>
            </>
          ) : (
            <span aria-hidden className="flex">
              <span className="p-4">
                <span className="block size-40" />
              </span>
              <span className="w-16" />
            </span>
          )}
          <Pressable
            aria-label={t('more', { name: food.name })}
            onClick={() => {
              change(food, source, 1)
            }}
            className="p-4 text-ink"
          >
            <span className={`flex size-40 items-center justify-center rounded-full bg-sunk`}>
              <Sign plus />
            </span>
          </Pressable>
        </span>
      </li>
    )
  }

  const library = foodLibrary(table ?? [], saved ?? [], locale === 'zh' ? 'zh' : 'en')
  const mine = library.filter((food) => food.origin !== 'table')
  // Own foods and edits win a name shared with a table entry.
  const byName = new Map(
    [...library.filter((food) => food.origin === 'table'), ...mine].map((food) => [
      nameKey(food.name),
      food,
    ]),
  )
  const editOf = (food: NewFood) => {
    const known = byName.get(nameKey(food.name))
    return known === undefined ? pastToEdit(food) : toEdit(known)
  }
  const needle = nameKey(query)
  const matches = needle === '' ? [] : searchFoods(library, query)
  const mineMatches = matches.filter((food) => food.origin !== 'table')
  const shown = new Set(mineMatches.map((food) => nameKey(food.name)))
  const pastMatches = searchPastFoods(foods ?? [], query).filter(
    (food) => !shown.has(nameKey(food.name)),
  )
  for (const food of pastMatches) shown.add(nameKey(food.name))
  const recent = (foods ?? []).toSorted((a, b) => b.lastAt.localeCompare(a.lastAt))
  const tableMatches = matches
    .filter((food) => food.origin === 'table' && !shown.has(nameKey(food.name)))
    .slice(0, domainConfig.foodTableResults)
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
  const frequent = (foods ?? []).slice(0, domainConfig.frequentFoods)
  // A food in the frequent list is not repeated under it.
  const usual = new Set(frequent.map((food) => nameKey(food.name)))
  const latest = recent
    .filter((food) => !usual.has(nameKey(food.name)))
    .slice(0, domainConfig.frequentFoods)
  // A saved food already in the frequent or recent list is listed there only.
  const listed = new Set([...frequent, ...latest].map((food) => nameKey(food.name)))
  const mineUnlisted = mine.filter((food) => !listed.has(nameKey(food.name)))
  const mineNames = new Set(mine.map((food) => nameKey(food.name)))
  const starters = noFoods
    ? domainConfig.starterFoods[mealType].flatMap(
        (id) => library.find((food) => food.key === id) ?? [],
      )
    : []
  const starterNames = new Set(starters.map((food) => nameKey(food.name)))
  // A chosen food stays where it was tapped.
  const tablePicks = chosen.filter(
    ({ source, food }) =>
      source === 'table' &&
      !mineNames.has(nameKey(food.name)) &&
      !starterNames.has(nameKey(food.name)),
  )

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
          {aiAccess === 'allowed' && (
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
          {noFoods && needle === '' && <p className="text-body text-ink-2">{t('noFoods')}</p>}
          {needle === '' ? (
            <>
              {section(t('mine'), libraryRows(mineUnlisted))}
              {section(
                t('table'),
                tablePicks.map((pick) => row(pick.food, 'table', editOf(pick.food))),
              )}
              {section(t('starters'), libraryRows(starters))}
              {section(t('frequent'), pastRows(frequent))}
              {section(t('recent'), pastRows(latest))}
            </>
          ) : (
            <>
              {section(t('results'), [...libraryRows(mineMatches), ...pastRows(pastMatches)])}
              {section(t('table'), libraryRows(tableMatches))}
            </>
          )}
          {needle !== '' && table !== null && shown.size === 0 && tableMatches.length === 0 && (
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
            new Map(current).set(nameKey(food.name), { food, count: 1, source }),
          )
        }}
        onEdited={(name) => {
          setPicks((current) => {
            const next = new Map(current)
            next.delete(nameKey(name))
            return next
          })
        }}
      />
    </div>
  )
}
