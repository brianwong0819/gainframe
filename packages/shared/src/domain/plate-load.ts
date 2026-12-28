import { builtInId } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import type { Exercise } from '../schemas/exercise.ts'
import type { ExerciseBar } from '../schemas/exercise-bar.ts'
import type { WeightUnit } from '../schemas/workout.ts'
import { toKg } from './weight-unit.ts'
import { exerciseLogType } from './workout.ts'

// The user's own bar weights, by unit and exercise ID; an exercise without an
// entry uses the usual bar.
export type CustomBarWeights = Record<WeightUnit, Readonly<Record<string, number>>>

type BarRow = Pick<
  ExerciseBar,
  'exerciseId' | 'weightUnit' | 'barWeight' | 'updatedAt' | 'deletedAt'
>

// The bar weight that applies to each exercise and unit: the most recently
// updated live row, since two devices can each create one before their first
// sync.
export function latestBarWeights(rows: readonly BarRow[]): CustomBarWeights {
  const weights: Record<WeightUnit, Record<string, number>> = { kg: {}, lb: {} }
  const live = rows.filter(({ deletedAt }) => deletedAt === null)
  for (const row of live.toSorted((a, b) => a.updatedAt.localeCompare(b.updatedAt))) {
    weights[row.weightUnit][row.exerciseId] = row.barWeight
  }
  return weights
}

const { bars, plates: plateSizes } = domainConfig
const ids = (numbers: readonly number[]) => new Set(numbers.map(builtInId))
const ezBar = ids(bars.ez.exercises)
const trapBar = ids(bars.trap.exercises)
const smithMachine = ids(bars.smithExercises)
const oneEnded = ids(bars.oneEndedExercises)

/**
 * The bar an exercise is loaded on, in `unit`: the user's weight for it, else
 * the usual one. Its weight is null for a Smith machine until the user sets
 * it, because machines differ too much to guess. Null when the exercise has no
 * plates on two sides: other equipment, a timed set, or a bar loaded at one end.
 */
export function exerciseBar(
  exerciseId: string,
  exercise: Pick<Exercise, 'equipment'> & { logType?: Exercise['logType'] | undefined },
  unit: WeightUnit,
  custom: CustomBarWeights,
): { weight: number | null } | null {
  const smith = smithMachine.has(exerciseId)
  if (exerciseLogType(exercise) !== 'weight_reps' || oneEnded.has(exerciseId)) return null
  if (exercise.equipment !== 'barbell' && !smith) return null
  const usual = smith
    ? null
    : ezBar.has(exerciseId)
      ? bars.ez[unit]
      : trapBar.has(exerciseId)
        ? bars.trap[unit]
        : bars.standard[unit]
  return { weight: custom[unit][exerciseId] ?? usual }
}

/**
 * The weight in kg an exercise never done before starts at: the empty bar, since
 * nothing lighter can be lifted on it. `domainConfig.firstSet` without a bar, or
 * with one whose weight is not known.
 */
export function firstWeightKg(...of: Parameters<typeof exerciseBar>): number {
  const [, , unit] = of
  const bar = exerciseBar(...of)?.weight
  return bar == null ? domainConfig.firstSet.weightKg : toKg(bar, unit)
}

/**
 * The plate sizes to load with, largest first: the usual ones, and a smaller
 * one when the barbell's weight step is finer than a pair of the smallest usual
 * plate. A coarser step takes none away: the stepper stops at multiples of the
 * step, and on a 45 lb bar a multiple of 10 lb needs the 2.5 lb plate.
 */
export function availablePlates(unit: WeightUnit, step: number): number[] {
  const { usual, small }: Record<'usual' | 'small', readonly number[]> = plateSizes[unit]
  if (usual.some((plate) => plate * 2 <= step)) return [...usual]
  const finest = small.find((plate) => plate * 2 <= step) ?? Math.min(...small)
  return [...usual, finest]
}

export type PlateLoad =
  // The plates on each side, largest first; none for the empty bar.
  | { kind: 'exact'; perSide: number[] }
  // Less than the bar alone.
  | { kind: 'belowBar' }
  // No plates make this weight; the nearest totals that some do.
  | { kind: 'between'; below: number; above: number }

// Weights are counted in hundredths, as they are stored, so sums are exact.
const HUNDREDTHS = 100

/**
 * What to put on each side of a bar of `bar` for `total`, all in one unit: the
 * fewest plates, larger ones first. A largest-plate-first pick alone would miss
 * sums such as 1 + 1 beside a 1.25 plate, so every sum up to the weight is
 * worked out.
 */
export function platesPerSide(total: number, bar: number, plates: readonly number[]): PlateLoad {
  const target = Math.round((total - bar) * HUNDREDTHS)
  if (target < 0) return { kind: 'belowBar' }
  const pairs = plates
    .toSorted((a, b) => b - a)
    .map((plate) => ({ plate, pair: Math.round(plate * 2 * HUNDREDTHS) }))
  const smallest = pairs.at(-1)?.pair
  if (smallest === undefined) throw new Error('No plates to load')

  // For each load: the fewest pairs that make it, and the largest of them. A
  // multiple of the smallest pair always lies within one pair above the target.
  const loads: ({ count: number; plate: number; pair: number } | null)[] = [
    { count: 0, plate: 0, pair: 0 },
  ]
  for (let load = 1; load <= target + smallest; load += 1) {
    let best: (typeof loads)[number] = null
    for (const { plate, pair } of pairs) {
      const rest = loads[load - pair]
      if (rest && (best === null || rest.count + 1 < best.count)) {
        best = { count: rest.count + 1, plate, pair }
      }
    }
    loads.push(best)
  }

  if (loads[target]) {
    const perSide: number[] = []
    for (let left = target; left > 0;) {
      const next = loads[left]
      if (!next) break
      perSide.push(next.plate)
      left -= next.pair
    }
    return { kind: 'exact', perSide }
  }
  const below = loads.findLastIndex((load, index) => load !== null && index < target)
  const above = loads.findIndex((load, index) => load !== null && index > target)
  const totalOf = (load: number) => Math.round(bar * HUNDREDTHS + load) / HUNDREDTHS
  return { kind: 'between', below: totalOf(below), above: totalOf(above) }
}
