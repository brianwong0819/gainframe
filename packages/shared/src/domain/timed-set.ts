import { domainConfig } from '../config.ts'
import type { LogType } from '../schemas/exercise.ts'
import type { WeightUnit, Workout, WorkoutSet } from '../schemas/workout.ts'
import type { LocalDate } from '../schemas/row.ts'
import { stepToGrid } from './weight-unit.ts'
import { withoutWarmUps } from './workout.ts'

// Timed and cardio sets (M1-14): their clock text, typed time, stepper taps,
// distance units and the values a new set starts from.

export type DistanceUnit = 'km' | 'mi'

// The international mile, exactly.
const M_PER_MI = 1609.344

const pad = (value: number) => String(value).padStart(2, '0')

// A time as a set or a running clock shows it: "0:45", "20:00", "1:05:00".
// Fractions are dropped and anything below 0 reads 0:00.
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return h > 0 ? `${String(h)}:${pad(m)}:${pad(s)}` : `${String(m)}:${pad(s)}`
}

// The time as typed digits, the form the keypad edits: 45 s is "45", 20 min
// is "2000" (`parseClock`).
export function clockDigits(seconds: number): string {
  return formatClock(seconds)
    .replaceAll(':', '')
    .replace(/^0+(?=\d)/, '')
}

// A typed time in seconds. Digits fill from the right, as on a timer: the
// last two are seconds and the two before them minutes ("45" is 0:45, "130"
// is 1:30, "2000" is 20:00); a time with colons ("1:30", "1:05:00") is read as
// written. Seconds or minutes past 59 carry over ("90" is 1:30). Null for
// anything else, and for a time outside 1 s to 24 h.
export function parseClock(text: string): number | null {
  const trimmed = text.trim()
  let parts: number[]
  if (/^\d{1,6}$/.test(trimmed)) {
    const digits = trimmed.padStart(6, '0')
    parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].map(Number)
  } else if (/^\d{1,3}(:\d{1,2}){1,2}$/.test(trimmed)) {
    parts = trimmed.split(':').map(Number)
  } else {
    return null
  }
  const seconds = parts.reduce((total, part) => total * 60 + part, 0)
  return seconds >= 1 && seconds <= 86_400 ? seconds : null
}

// One tap of the time stepper: the next multiple of the step for the log type
// (5 s for a hold, a minute for cardio), never below one step.
export function stepClock(seconds: number, logType: LogType, direction: -1 | 1): number {
  const step =
    logType === 'cardio' ? domainConfig.timedSet.cardioStepS : domainConfig.timedSet.holdStepS
  return Math.max(step, stepToGrid(seconds, step, direction))
}

// Distance follows the exercise's unit system: an exercise logged in pounds
// shows miles, as US gyms' machines do.
export function distanceUnitFor(unit: WeightUnit): DistanceUnit {
  return unit === 'kg' ? 'km' : 'mi'
}

// A stored distance (metres) in `unit`, to 0.01.
export function fromMeters(meters: number, unit: DistanceUnit): number {
  return Math.round((unit === 'km' ? meters / 1000 : meters / M_PER_MI) * 100) / 100
}

// A distance in `unit` as stored: metres, to the nearest metre.
export function toMeters(value: number, unit: DistanceUnit): number {
  return Math.round(unit === 'km' ? value * 1000 : value * M_PER_MI)
}

// One tap of the distance stepper, in `unit`; null once it steps below the
// first step, so a distance can be cleared with the minus button.
export function stepDistance(
  meters: number | null,
  unit: DistanceUnit,
  direction: -1 | 1,
): number | null {
  const step = domainConfig.timedSet.distanceStep
  const next = stepToGrid(meters === null ? 0 : fromMeters(meters, unit), step, direction)
  return next < step ? null : toMeters(next, unit)
}

// One tap of the machine level stepper; null below level 1.
export function stepLevel(level: number | null, direction: -1 | 1): number | null {
  const step = domainConfig.timedSet.levelStep
  const next = stepToGrid(level ?? 0, step, direction)
  return next < step ? null : Math.min(100, next)
}

export type CardioExtra = keyof typeof domainConfig.cardioExtras

// One tap of an optional machine figure's stepper (`domainConfig.cardioExtras`):
// the first tap gives its start value; below its minimum it is cleared.
export function stepCardioExtra(
  field: CardioExtra,
  value: number | null,
  direction: -1 | 1,
): number | null {
  const { step, start, min, max } = domainConfig.cardioExtras[field]
  if (value === null) return direction === 1 ? start : null
  const next = Math.round((value + direction * step) * 10) / 10
  return next < min ? null : Math.min(max, next)
}

// A typed machine figure: null (cleared) for an empty field or 0, undefined
// for text outside the figure's range, which is ignored. Whole numbers except
// the incline, which takes a decimal point or comma.
export function parseCardioExtra(field: CardioExtra, text: string): number | null | undefined {
  const trimmed = text.trim()
  if (trimmed === '' || Number(trimmed) === 0) return null
  const value = Number(trimmed.replace(',', '.'))
  const { min, max } = domainConfig.cardioExtras[field]
  const whole = field !== 'inclinePct'
  if (!Number.isFinite(value) || value < min || value > max) return undefined
  if (whole && !Number.isInteger(value)) return undefined
  return value
}

export type TimedSetValues = Pick<
  WorkoutSet,
  | 'kind'
  | 'weightKg'
  | 'reps'
  | 'durationS'
  | 'distanceM'
  | 'level'
  | 'energyKcal'
  | 'avgHeartRateBpm'
  | 'inclinePct'
  | 'floors'
>

// Values for the next timed or cardio set of a slot, chosen as `nextSetValues`
// chooses them: the Nth set of last time, else the slot's own last set, else
// last time's last set. Only timed sets are read, so a set logged before the
// exercise changed log type is skipped. A hold keeps its added load; cardio
// keeps its distance, level and incline, the machine's settings. The energy,
// heart rate and floors are read off the machine after each set, so they never
// carry over.
export function nextTimedValues(
  logType: Exclude<LogType, 'weight_reps'>,
  previous: readonly WorkoutSet[],
  current: readonly WorkoutSet[],
): TimedSetValues {
  const timed = (sets: readonly WorkoutSet[]) =>
    withoutWarmUps(sets).filter((set) => set.durationS !== null)
  const last = timed(previous)
  const mine = timed(current)
  const source = last[mine.length] ?? mine.at(-1) ?? last.at(-1)
  const cardio = logType === 'cardio'
  const { firstHoldS, firstCardioS } = domainConfig.timedSet
  return {
    kind: source?.kind ?? 'working',
    weightKg: cardio ? 0 : (source?.weightKg ?? 0),
    reps: 0,
    durationS: source?.durationS ?? (cardio ? firstCardioS : firstHoldS),
    distanceM: cardio ? (source?.distanceM ?? null) : null,
    level: cardio ? (source?.level ?? null) : null,
    energyKcal: null,
    avgHeartRateBpm: null,
    inclinePct: cardio ? (source?.inclinePct ?? null) : null,
    floors: null,
  }
}

export interface TimedPoint {
  workoutId: string
  localDate: LocalDate
  // A hold's longest set of the workout (the heavier load between equal
  // times); a cardio exercise's time and distance summed over the workout.
  durationS: number
  // The load added in that hold; 0 for cardio.
  weightKg: number
  // Null for a hold, and when a cardio set of the workout has no distance,
  // since a total missing a set would read as complete.
  distanceM: number | null
  // Whether the workout holds a new hold record, as `findPersonalRecords`
  // finds it: a longer time than every earlier workout. Cardio has none.
  record: boolean
}

/**
 * The progress of a timed or cardio exercise, one point per workout, oldest
 * first. A hold counts the sets that count towards its record (working or
 * failure); cardio counts every set but the warm-ups. Sets not done, deleted
 * or logged by reps are skipped, and so are deleted workouts.
 */
export function timedHistory(input: {
  exerciseId: string
  logType: Exclude<LogType, 'weight_reps'>
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
}): TimedPoint[] {
  const cardio = input.logType === 'cardio'
  const byWorkout = Map.groupBy(
    input.sets.filter(
      (set) =>
        set.exerciseId === input.exerciseId &&
        set.deletedAt === null &&
        set.completedAt !== null &&
        set.durationS !== null &&
        (cardio ? set.kind !== 'warmup' : set.kind === 'working' || set.kind === 'failure'),
    ),
    ({ workoutId }) => workoutId,
  )
  let highest: number | null = null
  return input.workouts
    .filter((workout) => workout.deletedAt === null)
    .toSorted((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .flatMap(({ id, localDate }): TimedPoint[] => {
      const sets = byWorkout.get(id)
      if (sets === undefined) return []
      if (cardio) {
        const distances = sets.flatMap(({ distanceM }) => distanceM ?? [])
        return [
          {
            workoutId: id,
            localDate,
            record: false,
            durationS: sets.reduce((total, set) => total + (set.durationS ?? 0), 0),
            weightKg: 0,
            distanceM:
              distances.length < sets.length
                ? null
                : distances.reduce((total, meters) => total + meters, 0),
          },
        ]
      }
      const longest = sets.reduce((top, set) =>
        (set.durationS ?? 0) - (top.durationS ?? 0) > 0 ||
        (set.durationS === top.durationS && set.weightKg > top.weightKg)
          ? set
          : top,
      )
      const durationS = longest.durationS ?? 0
      // The first workout is no record.
      const record = highest !== null && durationS > highest
      highest = Math.max(highest ?? 0, durationS)
      return [
        {
          workoutId: id,
          localDate,
          record,
          durationS,
          weightKg: longest.weightKg,
          distanceM: null,
        },
      ]
    })
}
