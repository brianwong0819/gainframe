import { funFactReferences } from '../config.ts'
import { addDays } from './nutrition.ts'
import { bar, counted, type FunTemplate, round, type Stats, sum, units } from './fun-fact-kit.ts'

const refs = funFactReferences

// Plates on each side of a 20 kg bar for `kg`, heaviest first; null when the
// standard plates cannot make it exactly.
export function platesPerSide(kg: number): number[] | null {
  let side = (kg - refs.barbellKg.value) / 2
  if (side < 0) return null
  const plates: number[] = []
  for (const plate of refs.platesKg.value) {
    while (side >= plate - 1e-9) {
      plates.push(plate)
      side -= plate
    }
  }
  return Math.abs(side) < 1e-9 ? plates : null
}

export const body: FunTemplate[] = [
  {
    id: 'gainWater',
    group: 'body',
    uses: ['litreOfWaterKg'],
    fact: ({ gainKg }) =>
      gainKg === null || gainKg < 1
        ? null
        : {
            values: { kg: round(gainKg, 1), litres: round(gainKg / refs.litreOfWaterKg.value, 1) },
            graphic: units(gainKg / refs.litreOfWaterKg.value, 'tall'),
          },
  },
  {
    id: 'gainPlate',
    group: 'body',
    uses: ['platesKg'],
    fact: ({ gainKg }) => {
      const plate = refs.platesKg.value.find((kg) => gainKg !== null && kg <= gainKg)
      if (gainKg === null || plate === undefined) return null
      return {
        values: { kg: round(gainKg, 1), plate },
        graphic: {
          kind: 'bars',
          rows: [
            bar('youGained', round(gainKg, 1), 'kg', true),
            bar('plate', plate, 'kg', false, { kg: plate }),
          ],
        },
      }
    },
  },
  {
    id: 'gainEggsPerWeek',
    group: 'body',
    uses: ['egg'],
    fact: ({ journey }) => {
      const perWeek = journey.weight?.kgPerWeek ?? null
      if (perWeek === null) return null
      const eggs = (perWeek * 1000) / refs.egg.grams
      return eggs < 1
        ? null
        : {
            values: { grams: round(perWeek * 1000), eggs: round(eggs, 1) },
            graphic: units(eggs, 'dot'),
          }
    },
  },
  {
    id: 'strengthOutpacesWeight',
    group: 'body',
    uses: [],
    fact: ({ gainKg, firstKg, lifts }) => {
      if (gainKg === null || firstKg === null) return null
      const weightChange = gainKg / firstKg
      const faster = lifts.filter(({ change }) => change > weightChange).slice(0, 2)
      const top = faster[0]
      if (top === undefined) return null
      return {
        values: {
          weight: round(weightChange * 100),
          exerciseId: top.exerciseId,
          lift: round(top.change * 100),
        },
        graphic: {
          kind: 'bars',
          rows: [
            bar('bodyWeight', round(weightChange * 100), 'percent', false),
            ...faster.map(({ exerciseId, change }) =>
              bar('exercise', round(change * 100), 'percent', true, { exerciseId }),
            ),
          ],
        },
      }
    },
  },
  {
    id: 'liftsYourself',
    group: 'body',
    uses: [],
    fact: ({ lifts, weightNow, firstKg }) => {
      if (weightNow === null || firstKg === null) return null
      const lift = lifts.find(({ first, best }) => first.value < firstKg && best.value >= weightNow)
      if (lift === undefined) return null
      const { exerciseId } = lift
      return {
        values: {
          exerciseId,
          firstKg: round(lift.first.value, 1),
          firstRatio: round(lift.first.value / firstKg, 2),
          nowKg: round(lift.best.value, 1),
          extraKg: round(lift.best.value - weightNow, 1),
        },
        graphic: {
          kind: 'bars',
          rows: [
            bar('firstBodyWeight', round(firstKg, 1), 'kg', false),
            bar('firstLift', round(lift.first.value, 1), 'kg', false, { exerciseId }),
            bar('nowBodyWeight', round(weightNow, 1), 'kg', false),
            bar('nowLift', round(lift.best.value, 1), 'kg', true, { exerciseId }),
          ],
        },
      }
    },
  },
]

// The heaviest counted set of each barbell exercise in its first workout and
// its heaviest ever, when the standard plates make both.
function plateChange({ entries, input }: Stats) {
  const heaviest = new Map<string, { first: number; best: number }>()
  for (const { summary } of entries) {
    for (const { slot, sets } of summary.exercises) {
      if (!input.isBarbell(slot.exerciseId)) continue
      const top = Math.max(...sets.filter(counted).map(({ weightKg }) => weightKg))
      if (!Number.isFinite(top)) continue
      const known = heaviest.get(slot.exerciseId)
      heaviest.set(slot.exerciseId, {
        first: known?.first ?? top,
        best: Math.max(known?.best ?? top, top),
      })
    }
  }
  return [...heaviest]
    .flatMap(([exerciseId, { first, best }]) => {
      const before = platesPerSide(first)
      const after = platesPerSide(best)
      return before === null || after === null || best <= first
        ? []
        : [{ exerciseId, first, best, before, after }]
    })
    .toSorted((a, b) => b.best - b.first - (a.best - a.first))[0]
}

export const strength: FunTemplate[] = [
  {
    id: 'bodyweightMultiple',
    group: 'strength',
    uses: [],
    fact: ({ lifts, weightNow, firstKg }) => {
      if (weightNow === null || firstKg === null) return null
      const lift = lifts
        .filter(({ best }) => best.value >= weightNow)
        .toSorted((a, b) => b.best.value - a.best.value)[0]
      if (lift === undefined) return null
      const ratio = round(lift.best.value / weightNow, 2)
      const firstRatio = round(lift.first.value / firstKg, 2)
      return {
        values: { exerciseId: lift.exerciseId, kg: round(lift.best.value, 1), ratio, firstRatio },
        graphic: {
          kind: 'bars',
          rows: [bar('firstDay', firstRatio, 'ratio', false), bar('now', ratio, 'ratio', true)],
        },
      }
    },
  },
  {
    id: 'platesAdded',
    group: 'strength',
    uses: ['barbellKg', 'platesKg'],
    fact: (stats) => {
      const change = plateChange(stats)
      if (change === undefined) return null
      return {
        values: {
          exerciseId: change.exerciseId,
          firstKg: change.first,
          nowKg: change.best,
          perSideKg: (change.best - change.first) / 2,
        },
        graphic: {
          kind: 'plates',
          rows: [
            { label: 'first', kg: change.first, plates: change.before },
            { label: 'now', kg: change.best, plates: change.after },
          ],
        },
      }
    },
  },
  {
    id: 'biggestGain',
    group: 'strength',
    uses: [],
    fact: ({ lifts }) => {
      const lift = lifts.toSorted((a, b) => b.change - a.change)[0]
      if (lift === undefined || lift.change < 0.1) return null
      const { exerciseId } = lift
      return {
        values: {
          exerciseId,
          percent: round(lift.change * 100),
          firstKg: round(lift.first.value, 1),
          nowKg: round(lift.best.value, 1),
        },
        graphic: {
          kind: 'bars',
          rows: [
            bar('firstDay', round(lift.first.value, 1), 'kg', false),
            bar('now', round(lift.best.value, 1), 'kg', true),
          ],
        },
      }
    },
  },
  {
    id: 'doubled',
    group: 'strength',
    uses: [],
    fact: ({ lifts }) => {
      const lift = lifts.find(({ change }) => change >= 1)
      if (lift === undefined) return null
      const times = round(lift.best.value / lift.first.value, 1)
      return {
        values: {
          exerciseId: lift.exerciseId,
          times,
          firstKg: round(lift.first.value, 1),
          nowKg: round(lift.best.value, 1),
        },
        graphic: units(lift.best.value / lift.first.value, 'square'),
      }
    },
  },
  {
    id: 'moreReps',
    group: 'strength',
    uses: [],
    fact: ({ journey }) => {
      const lift = journey.lifts.find(({ measure, change }) => measure === 'reps' && change > 0)
      if (lift === undefined) return null
      const { exerciseId } = lift
      return {
        values: { exerciseId, first: lift.first.value, best: lift.best.value },
        graphic: {
          kind: 'bars',
          rows: [
            bar('firstDay', lift.first.value, 'count', false),
            bar('now', lift.best.value, 'count', true),
          ],
        },
      }
    },
  },
  {
    id: 'records',
    group: 'strength',
    uses: [],
    fact: ({ entries }) => {
      const count = sum(entries.map(({ summary }) => summary.recordCount))
      return count < 5
        ? null
        : { values: { count, workouts: entries.length }, graphic: units(count, 'square') }
    },
  },
  {
    id: 'recentRecords',
    group: 'strength',
    uses: [],
    fact: ({ entries, input }) => {
      const recent = entries.filter(({ workout }) => workout.localDate > addDays(input.today, -30))
      const withRecord = recent.filter(({ summary }) => summary.recordCount > 0).length
      if (withRecord === 0) return null
      return {
        values: { withRecord, workouts: recent.length },
        graphic: {
          kind: 'units',
          shape: 'square',
          perCell: 1,
          cells: recent.map(({ summary }) => (summary.recordCount > 0 ? 'accent' : 'soft')),
        },
      }
    },
  },
]

export const volume: FunTemplate[] = [
  {
    id: 'totalMyvi',
    group: 'volume',
    uses: ['myviKg'],
    fact: ({ volumeKg, entries }) => {
      const cars = volumeKg / refs.myviKg.value
      return cars < 1
        ? null
        : {
            values: {
              tonnes: round(volumeKg / 1000, 1),
              cars: round(cars),
              workouts: entries.length,
            },
            graphic: units(cars, 'wide'),
          }
    },
  },
  {
    id: 'total737',
    group: 'volume',
    uses: ['boeing737Kg'],
    fact: ({ volumeKg }) => {
      const planes = volumeKg / refs.boeing737Kg.value
      return planes < 1
        ? null
        : {
            values: { tonnes: round(volumeKg / 1000), planes: round(planes, 1) },
            graphic: units(planes, 'wide'),
          }
    },
  },
  {
    id: 'totalYou',
    group: 'volume',
    uses: [],
    fact: ({ volumeKg, weightNow }) => {
      if (weightNow === null) return null
      const times = volumeKg / weightNow
      return times < 100
        ? null
        : {
            values: { tonnes: round(volumeKg / 1000, 1), times: round(times) },
            graphic: units(times, 'dot'),
          }
    },
  },
  {
    id: 'bestSession',
    group: 'volume',
    uses: ['myviKg'],
    fact: ({ entries }) => {
      const best = entries.toSorted((a, b) => b.summary.volumeKg - a.summary.volumeKg)[0]
      if (best === undefined) return null
      const cars = best.summary.volumeKg / refs.myviKg.value
      return cars < 1
        ? null
        : {
            values: {
              kg: round(best.summary.volumeKg),
              date: best.workout.localDate,
              cars: round(cars, 1),
            },
            graphic: units(cars, 'wide'),
          }
    },
  },
  {
    id: 'firstVsBestSession',
    group: 'volume',
    uses: [],
    fact: ({ entries }) => {
      const first = entries[0]?.summary.volumeKg ?? 0
      const best = Math.max(0, ...entries.map(({ summary }) => summary.volumeKg))
      if (first <= 0 || best / first < 1.5) return null
      return {
        values: { firstKg: round(first), bestKg: round(best), times: round(best / first, 1) },
        graphic: {
          kind: 'bars',
          rows: [
            bar('firstSession', round(first), 'kg', false),
            bar('bestSession', round(best), 'kg', true),
          ],
        },
      }
    },
  },
  {
    id: 'totalReps',
    group: 'volume',
    uses: [],
    fact: ({ reps, entries }) =>
      reps < 1000
        ? null
        : {
            values: { reps, perWorkout: round(reps / entries.length) },
            graphic: units(reps, 'dot'),
          },
  },
  {
    id: 'batuCaves',
    group: 'volume',
    uses: ['batuCavesSteps'],
    fact: ({ reps }) => {
      const climbs = reps / refs.batuCavesSteps.value
      return climbs < 1
        ? null
        : { values: { reps, climbs: round(climbs, 1) }, graphic: units(climbs, 'tall') }
    },
  },
  {
    id: 'totalSets',
    group: 'volume',
    uses: [],
    fact: ({ working, entries }) =>
      working.length < 50
        ? null
        : {
            values: { sets: working.length, perWorkout: round(working.length / entries.length, 1) },
            graphic: units(working.length, 'square'),
          },
  },
]
