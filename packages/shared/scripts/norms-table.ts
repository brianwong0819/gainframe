import type { Sex } from '../src/schemas/profile.ts'

// The pure half of strength-norms.ts: which competition entries count, and how
// they become cells of percentile breakpoints.

export const lifts = ['squat', 'bench', 'deadlift'] as const
export type Lift = (typeof lifts)[number]

// Breakpoints in every cell.
export const percentiles = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95]

// Upper edges in kg; the last band has none. The International Powerlifting
// Federation's classes, so that a band is one that people compete in.
export const weightEdges: Readonly<Record<Sex, readonly number[]>> = {
  male: [53, 59, 66, 74, 83, 93, 105, 120],
  female: [43, 47, 52, 57, 63, 69, 76, 84],
}

export const ageBands = [
  { from: 14, to: 17 },
  { from: 18, to: 35 },
  { from: 36, to: 45 },
  { from: 46, to: 55 },
  { from: 56, to: 65 },
  { from: 66, to: 75 },
]

export interface Entry {
  name: string
  sex: Sex
  age: number
  bodyWeightKg: number
  bestKg: Readonly<Record<Lift, number>>
}

export interface Cell {
  /** Upper edge of the body-weight band in kg; null for the heaviest. */
  toKg: number | null
  lifters: number
  /** The lift as hundredths of body weight at each percentile. */
  pct: number[]
}

/** Each lifter's best multiple of body weight in one body-weight band. */
export interface Band {
  toKg: number | null
  best: ReadonlyMap<string, number>
}

const sexOf: Readonly<Record<string, Sex>> = { M: 'male', F: 'female' }
const notCounted = new Set(['DQ', 'DD', 'NS'])
// World Para Powerlifting, a bench-only sport, and the adapted divisions of
// other federations. Many of their lifters have lower-limb impairments, so a
// multiple of body weight does not compare them with lifters who do all three.
const paraFederation = 'WPPO'
const adaptedDivision = /\bpara|disab|adaptive|wheelchair|amput|special|physically/i

/**
 * A reader for the lines under `header`. It returns null for an entry that is
 * not comparable: equipped, not drug-tested, unsanctioned, disqualified, from
 * para powerlifting, or without the lifter's age or body weight. The format has no quoted fields.
 */
export function entryReader(header: string): (line: string) => Entry | null {
  const names = header.split(',')
  const column = (name: string) => {
    const index = names.indexOf(name)
    if (index < 0) throw new Error(`The snapshot has no column ${name}`)
    return (fields: readonly string[]) => fields[index] ?? ''
  }
  const name = column('Name')
  const sexCode = column('Sex')
  const equipment = column('Equipment')
  const ageText = column('Age')
  const bodyWeight = column('BodyweightKg')
  const squat = column('Best3SquatKg')
  const bench = column('Best3BenchKg')
  const deadlift = column('Best3DeadliftKg')
  const place = column('Place')
  const division = column('Division')
  const federation = column('Federation')
  const tested = column('Tested')
  const sanctioned = column('Sanctioned')

  return (line) => {
    const fields = line.split(',')
    if (equipment(fields) !== 'Raw' || tested(fields) !== 'Yes') return null
    if (sanctioned(fields) !== 'Yes' || notCounted.has(place(fields))) return null
    if (federation(fields) === paraFederation || adaptedDivision.test(division(fields))) return null
    const sex = sexOf[sexCode(fields)]
    const bodyWeightKg = Number(bodyWeight(fields))
    // "23.5" is a lifter known by birth year who turns 24 that year, which is
    // how the app counts age too.
    const age = Math.round(Number(ageText(fields)))
    if (sex === undefined || age === 0 || bodyWeightKg <= 0) return null
    return {
      name: name(fields),
      sex,
      age,
      bodyWeightKg,
      bestKg: {
        squat: Number(squat(fields)),
        bench: Number(bench(fields)),
        deadlift: Number(deadlift(fields)),
      },
    }
  }
}

/** Which of `edges` bands a body weight falls in; an edge belongs to the lighter band. */
export function weightBandIndex(edges: readonly number[], bodyWeightKg: number): number {
  const index = edges.findIndex((edge) => bodyWeightKg <= edge)
  return index < 0 ? edges.length : index
}

/** Each lifter once, with the better of the two bands' figures. */
export function mergeBest(a: Band['best'], b: Band['best']): Map<string, number> {
  const merged = new Map(a)
  for (const [name, times] of b) merged.set(name, Math.max(times, merged.get(name) ?? 0))
  return merged
}

/**
 * Joins every band under `minLifters` to its smaller neighbour, the smallest
 * band first. Returns no band when all of them together are too few.
 */
export function mergeSmallBands(bands: readonly Band[], minLifters: number): Band[] {
  const merged = [...bands]
  for (;;) {
    const sizes = merged.map((band) => band.best.size)
    const smallest = Math.min(...sizes)
    if (smallest >= minLifters) return merged
    if (merged.length <= 1) return []
    const index = sizes.indexOf(smallest)
    const joinsNext = (sizes[index + 1] ?? Infinity) < (sizes[index - 1] ?? Infinity)
    const first = joinsNext ? index : index - 1
    const [lighter, heavier] = merged.slice(first, first + 2)
    if (lighter === undefined || heavier === undefined) return []
    merged.splice(first, 2, {
      toKg: heavier.toKg,
      best: mergeBest(lighter.best, heavier.best),
    })
  }
}

/** The value below which `percentile` % of `sorted` lies, interpolated between ranks. */
function quantile(sorted: ArrayLike<number>, percentile: number): number {
  const rank = ((sorted.length - 1) * percentile) / 100
  const lower = sorted[Math.floor(rank)]
  const upper = sorted[Math.ceil(rank)]
  if (lower === undefined || upper === undefined) throw new Error('No values')
  return lower + (upper - lower) * (rank % 1)
}

/** The values at `at` percentiles of a band's lifters. */
export function quantilesOf(best: Band['best'], at: readonly number[]): number[] {
  const sorted = Float64Array.from(best.values()).sort()
  return at.map((percentile) => quantile(sorted, percentile))
}

export function cellOf({ toKg, best }: Band): Cell {
  return {
    toKg,
    lifters: best.size,
    pct: quantilesOf(best, percentiles).map((times) => Math.round(times * 100)),
  }
}
