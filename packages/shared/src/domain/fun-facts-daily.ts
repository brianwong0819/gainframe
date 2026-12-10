import { domainConfig, funFactReferences } from '../config.ts'
import type { Food } from '../schemas/food.ts'
import type { LocalDate } from '../schemas/row.ts'
import { currentFoods } from './food-library.ts'
import { bar, type FunTemplate, mean, round, sum, units } from './fun-fact-kit.ts'
import type { Journey } from './journey.ts'
import { addDays } from './nutrition.ts'

const config = domainConfig.funFacts
const refs = funFactReferences

// A reference food's figures per 100 g: the user's edit of its table entry
// when there is one.
function foodReference(
  food: (typeof refs)['egg' | 'chickenBreast' | 'riceBowl' | 'nasiLemak'],
  foods: readonly Food[],
) {
  const edit = currentFoods(foods).find(({ tableId }) => tableId === food.tableId)
  const per100 = edit ?? food
  return {
    proteinG: (per100.proteinPer100G * food.grams) / 100,
    kcal: (per100.kcalPer100G * food.grams) / 100,
  }
}

// The longest run of weeks with at least `streakWorkouts` workouts.
function longestStreak(journey: Journey): number {
  let run = 0
  let best = 0
  for (const { workouts } of journey.grid) {
    run = workouts.length >= domainConfig.journey.streakWorkouts ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

type Period = 'morning' | 'afternoon' | 'evening'
const periodOf = (hour: number): Period =>
  hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
const clock = (hour: number) => ({
  hour: Math.floor(hour),
  minute: Math.floor((hour % 1) * 60 + 1e-6),
})

export const time: FunTemplate[] = [
  {
    id: 'hoursTrained',
    group: 'time',
    uses: [],
    fact: ({ hours, restHours }) =>
      hours < 5 || restHours > hours
        ? null
        : {
            values: { hours: round(hours), restHours: round(restHours) },
            graphic: units(hours - restHours, 'tall', restHours),
          },
  },
  {
    id: 'restFootball',
    group: 'time',
    uses: ['footballMatchMin'],
    fact: ({ restHours }) => {
      const matches = (restHours * 60) / refs.footballMatchMin.value
      return matches < 1
        ? null
        : {
            values: { hours: round(restHours, 1), matches: round(matches, 1) },
            graphic: units(matches, 'wide'),
          }
    },
  },
  {
    id: 'shareOfTime',
    group: 'time',
    uses: [],
    fact: ({ hours, journey }) =>
      journey.day < 14 || hours <= 0
        ? null
        : {
            values: {
              hours: round(hours),
              days: journey.day,
              percent: round((hours / (journey.day * 24)) * 100, 1),
            },
            graphic: {
              kind: 'bars',
              rows: [
                bar('trained', round(hours), 'hours', true),
                bar('sinceDayOne', journey.day * 24, 'hours', false),
              ],
            },
          },
  },
  {
    id: 'startHabit',
    group: 'time',
    uses: [],
    fact: ({ starts }) => {
      if (starts.length < config.habitMinWorkouts) return null
      const groups = Map.groupBy(starts, periodOf)
      const top = [...groups].find(([, hours]) => hours.length / starts.length >= config.habitShare)
      if (top === undefined) return null
      return {
        values: { period: top[0], count: top[1].length, total: starts.length },
        graphic: { kind: 'day', hours: starts },
      }
    },
  },
  {
    id: 'earliestStart',
    group: 'time',
    uses: [],
    fact: ({ starts }) => {
      const earliest = Math.min(...starts)
      return starts.length < 5 || earliest >= 9
        ? null
        : { values: clock(earliest), graphic: { kind: 'day', hours: starts } }
    },
  },
  {
    id: 'latestStart',
    group: 'time',
    uses: [],
    fact: ({ starts }) => {
      const latest = Math.max(...starts)
      return starts.length < 5 || latest < 20
        ? null
        : { values: clock(latest), graphic: { kind: 'day', hours: starts } }
    },
  },
  {
    id: 'longestSession',
    group: 'time',
    uses: [],
    fact: ({ entries }) => {
      const minutes = entries.flatMap(({ summary, workout }) =>
        summary.durationS === null
          ? []
          : [{ minutes: summary.durationS / 60, date: workout.localDate }],
      )
      const longest = minutes.toSorted((a, b) => b.minutes - a.minutes)[0]
      const average = mean(minutes.map((each) => each.minutes))
      if (minutes.length < 3 || longest === undefined || average === null) return null
      return {
        values: { minutes: round(longest.minutes), date: longest.date, average: round(average) },
        graphic: {
          kind: 'bars',
          rows: [
            bar('longest', round(longest.minutes), 'minutes', true),
            bar('average', round(average), 'minutes', false),
          ],
        },
      }
    },
  },
]

// Protein met on how many of `days` past days, ending on `to`.
function metDays(journey: Journey, from: LocalDate, to: LocalDate) {
  const days = journey.grid
    .flatMap((week) => week.days)
    .filter(({ localDate, inSpan }) => inSpan && localDate >= from && localDate <= to)
  return days.filter(({ protein }) => protein === 'met').length
}

export const food: FunTemplate[] = [
  {
    id: 'proteinEggs',
    group: 'food',
    uses: ['egg'],
    fact: ({ proteinG, pastDays, input }) => {
      const egg = foodReference(refs.egg, input.foods)
      const eggs = proteinG / egg.proteinG
      return eggs < 10
        ? null
        : {
            values: {
              kg: round(proteinG / 1000, 1),
              eggs: round(eggs),
              days: pastDays,
              perEgg: round(egg.proteinG, 1),
            },
            graphic: units(eggs, 'dot'),
          }
    },
  },
  {
    id: 'proteinChicken',
    group: 'food',
    uses: ['chickenBreast'],
    fact: ({ proteinG, input }) => {
      const kg = proteinG / foodReference(refs.chickenBreast, input.foods).proteinG
      return kg < 1
        ? null
        : {
            values: { proteinKg: round(proteinG / 1000, 1), chickenKg: round(kg, 1) },
            graphic: units(kg, 'square'),
          }
    },
  },
  {
    id: 'kcalNasiLemak',
    group: 'food',
    uses: ['nasiLemak'],
    fact: ({ kcal, input }) => {
      const plates = kcal / foodReference(refs.nasiLemak, input.foods).kcal
      return plates < 10
        ? null
        : { values: { kcal: round(kcal), plates: round(plates) }, graphic: units(plates, 'wide') }
    },
  },
  {
    id: 'kcalRice',
    group: 'food',
    uses: ['riceBowl'],
    fact: ({ kcal, input }) => {
      const bowls = kcal / foodReference(refs.riceBowl, input.foods).kcal
      return bowls < 10
        ? null
        : { values: { kcal: round(kcal), bowls: round(bowls) }, graphic: units(bowls, 'dot') }
    },
  },
  {
    id: 'favoriteFood',
    group: 'food',
    uses: [],
    fact: ({ input }) => {
      const counts = [...Map.groupBy(input.foodNames, (name) => name.trim().toLocaleLowerCase())]
        .map(([, names]) => ({ name: names[0]?.trim() ?? '', count: names.length }))
        .toSorted((a, b) => b.count - a.count)
      const [top, second] = counts
      if (top === undefined || top.count < 5 || (second !== undefined && second.count >= top.count))
        return null
      return {
        values: { name: top.name, count: top.count },
        graphic: {
          kind: 'bars',
          rows: counts
            .slice(0, 3)
            .map(({ name, count }, index) => bar('food', count, 'count', index === 0, { name })),
        },
      }
    },
  },
  {
    id: 'bestProteinDay',
    group: 'food',
    uses: ['egg'],
    fact: ({ foodDays, input }) => {
      const egg = foodReference(refs.egg, input.foods)
      const best = foodDays.toSorted((a, b) => b.proteinG - a.proteinG)[0]
      if (best === undefined || best.proteinG < 30) return null
      const eggs = best.proteinG / egg.proteinG
      return {
        values: { g: round(best.proteinG), date: best.localDate, eggs: round(eggs) },
        graphic: units(eggs, 'dot'),
      }
    },
  },
  {
    id: 'proteinSteadier',
    group: 'food',
    uses: [],
    fact: ({ journey, input }) => {
      if (journey.protein === null || journey.day < 61) return null
      const yesterday = addDays(input.today, -1)
      const first = metDays(journey, journey.dayOne, addDays(journey.dayOne, 29))
      const last = metDays(journey, addDays(yesterday, -29), yesterday)
      if (last <= first) return null
      return {
        values: { first, last },
        graphic: {
          kind: 'bars',
          rows: [bar('firstMonth', first, 'days', false), bar('last30', last, 'days', true)],
        },
      }
    },
  },
  {
    id: 'trainingDayProtein',
    group: 'food',
    uses: [],
    fact: ({ foodDays, journey }) => {
      const trained = new Set(
        journey.grid.flatMap(({ days }) =>
          days.filter((day) => day.trained).map((day) => day.localDate),
        ),
      )
      const [onDays, offDays] = [true, false].map((wanted) =>
        foodDays
          .filter(({ localDate }) => trained.has(localDate) === wanted)
          .map(({ proteinG }) => proteinG),
      )
      const on = mean(onDays ?? [])
      const off = mean(offDays ?? [])
      if (
        on === null ||
        off === null ||
        (onDays?.length ?? 0) < 5 ||
        (offDays?.length ?? 0) < 5 ||
        on <= off
      )
        return null
      return {
        values: { trainingG: round(on), restG: round(off) },
        graphic: {
          kind: 'bars',
          rows: [
            bar('trainingDays', round(on), 'g', true),
            bar('restDays', round(off), 'g', false),
          ],
        },
      }
    },
  },
]

export const habit: FunTemplate[] = [
  {
    id: 'streak',
    group: 'habit',
    uses: [],
    fact: ({ journey }) => {
      if (journey.streakWeeks < 2) return null
      const full = (workouts: number) => workouts >= domainConfig.journey.streakWorkouts
      return {
        values: { weeks: journey.streakWeeks },
        graphic: {
          kind: 'units',
          shape: 'square',
          perCell: 1,
          cells: journey.grid
            .slice(-config.maxCells)
            .map(({ workouts }) => (full(workouts.length) ? 'accent' : 'soft')),
        },
      }
    },
  },
  {
    id: 'longestStreak',
    group: 'habit',
    uses: [],
    fact: ({ journey }) => {
      const weeks = longestStreak(journey)
      return weeks < 3 || weeks <= journey.streakWeeks
        ? null
        : { values: { weeks, current: journey.streakWeeks }, graphic: units(weeks, 'square') }
    },
  },
  {
    id: 'favoriteWeekday',
    group: 'habit',
    uses: [],
    fact: ({ journey }) => {
      const counts = Array.from({ length: 7 }, (_, index) =>
        sum(journey.grid.map(({ days }) => (days[index]?.trained === true ? 1 : 0))),
      )
      const ranked = counts
        .map((count, index) => ({ day: index + 1, count }))
        .toSorted((a, b) => b.count - a.count)
      const [top, second] = ranked
      if (
        journey.workouts < 8 ||
        top === undefined ||
        second === undefined ||
        top.count <= second.count
      )
        return null
      return {
        values: { day: top.day, count: top.count, total: journey.workouts },
        graphic: {
          kind: 'bars',
          rows: counts.map((count, index) =>
            bar('weekday', count, 'count', index + 1 === top.day, { day: index + 1 }),
          ),
        },
      }
    },
  },
  {
    id: 'foodLogged',
    group: 'habit',
    uses: [],
    fact: ({ foodDays, pastDays }) => {
      const logged = foodDays.length
      if (pastDays < 14 || logged / pastDays < 0.5) return null
      return {
        values: { logged, days: pastDays },
        graphic: units(logged, 'square', pastDays - logged),
      }
    },
  },
  {
    id: 'moreOften',
    group: 'habit',
    uses: [],
    fact: ({ journey }) => {
      // Full weeks only: the first may start mid-week and the current is not over.
      const weeks = journey.grid.slice(1, -1).map(({ workouts }) => workouts.length)
      if (weeks.length < 8) return null
      const first = mean(weeks.slice(0, 4)) ?? 0
      const last = mean(weeks.slice(-4)) ?? 0
      if (last <= first) return null
      return {
        values: { first: round(first, 1), last: round(last, 1) },
        graphic: {
          kind: 'bars',
          rows: [
            bar('firstWeeks', round(first, 1), 'count', false),
            bar('lastWeeks', round(last, 1), 'count', true),
          ],
        },
      }
    },
  },
  {
    id: 'workoutCount',
    group: 'habit',
    uses: [],
    fact: ({ journey }) => {
      const weeks = journey.grid.length
      return journey.workouts < 10
        ? null
        : {
            values: { count: journey.workouts, weeks, perWeek: round(journey.workouts / weeks, 1) },
            graphic: units(journey.workouts, 'square'),
          }
    },
  },
  {
    id: 'proteinDays',
    group: 'habit',
    uses: [],
    fact: ({ journey }) => {
      const protein = journey.protein
      if (protein === null || protein.metDays < 7) return null
      return {
        values: { met: protein.metDays, logged: protein.loggedDays },
        graphic: units(protein.metDays, 'square', protein.loggedDays - protein.metDays),
      }
    },
  },
]
