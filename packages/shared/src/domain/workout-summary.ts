import { domainConfig } from '../config.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import type { LocalDate } from '../schemas/row.ts'
import {
  beatsMeasured,
  cutShort,
  findPersonalRecords,
  type LoadRules,
  measured,
  type PlannedSets,
  type RecordKind,
  recordBook,
  totalVolumeKg,
  withoutWarmUps,
} from './workout.ts'

export interface ExerciseSummary {
  slot: WorkoutExercise
  // The completed sets, warm-ups included, in the order they were done; sets
  // logged later (`loggedLaterAt`) follow in position order.
  sets: WorkoutSet[]
  setsDone: number
  volumeKg: number
  // The heaviest completed working or failure set, most reps first among equal
  // weights; null when the slot has none.
  topSet: WorkoutSet | null
  // The set of this slot that holds the exercise's new record, if any.
  record: { set: WorkoutSet; kind: RecordKind } | null
}

export interface WorkoutSummary {
  // Null while the workout has not ended and for one without a clock
  // (`hasClock`); see `durationS` for a workout left open long after its last set.
  durationS: number | null
  volumeKg: number
  setsDone: number
  // The exercises with a new record.
  recordCount: number
  // The planned sets of a workout cut short (`cutShort`), else null. Known only
  // when the workout's sets not done were given too.
  cutShort: PlannedSets | null
  exercises: ExerciseSummary[]
}

// The figures shown when a workout ends and in its history entry: duration,
// volume, completed sets (warm-ups included) and records, overall and per
// exercise slot in slot order. `sets` are the workout's own sets; `history` the
// earlier sets of the same exercises (see `findPersonalRecords`).
export function summarizeWorkout(input: {
  workout: Workout
  slots: readonly WorkoutExercise[]
  sets: readonly WorkoutSet[]
  history: readonly WorkoutSet[]
  load: LoadRules
}): WorkoutSummary {
  const { history, ...own } = input
  const records = findPersonalRecords(input.sets.filter(isCompleted), history, input.load)
  return summarize({ ...own, records })
}

const isCompleted = (set: WorkoutSet) => set.deletedAt === null && set.completedAt !== null

function summarize(input: {
  workout: Workout
  slots: readonly WorkoutExercise[]
  sets: readonly WorkoutSet[]
  // The kind of record each record set of the workout holds, by set id.
  records: ReadonlyMap<string, RecordKind>
  load: LoadRules
}): WorkoutSummary {
  const { workout, records, load } = input
  const liveSlots = input.slots
    .filter((slot) => slot.deletedAt === null)
    .toSorted((a, b) => a.position - b.position)
  const done = input.sets.filter(isCompleted)
  const exercises = liveSlots.map((slot): ExerciseSummary => {
    const sets = done
      .filter((set) => set.workoutExerciseId === slot.id)
      .toSorted(
        (a, b) =>
          Date.parse(a.completedAt ?? '') - Date.parse(b.completedAt ?? '') ||
          a.position - b.position,
      )
    const recordSet = sets.find(({ id }) => records.has(id))
    const kind = recordSet && records.get(recordSet.id)
    return {
      slot,
      sets,
      setsDone: sets.length,
      volumeKg: totalVolumeKg(sets, load),
      topSet: topSet(sets),
      record: recordSet && kind ? { set: recordSet, kind } : null,
    }
  })
  return {
    durationS: durationS(workout, done),
    volumeKg: exercises.reduce((sum, exercise) => sum + exercise.volumeKg, 0),
    setsDone: exercises.reduce((sum, exercise) => sum + exercise.setsDone, 0),
    recordCount: exercises.filter(({ record }) => record !== null).length,
    cutShort: cutShort(input.slots, input.sets),
    exercises,
  }
}

export interface SummaryComparison {
  // The change in volume as a fraction of the earlier volume (0.25 = a quarter
  // more); null when the earlier workout had none.
  volumeChange: number | null
  // By slot id: this workout's top-set weight minus the earlier one's, in kg,
  // for the exercises both workouts have a top set of. An exercise with several
  // slots is compared slot by slot when both workouts have as many, else only
  // its heaviest slot with the earlier heaviest.
  topWeightDeltaKg: Map<string, number>
  // By slot id, for the slots compared whose top weight is the same both
  // times: how many more reps the top set had, negative for fewer.
  topRepsDelta: Map<string, number>
}

// How a workout did against an earlier one, normally the last time the same
// plan day was done.
export function compareSummaries(
  current: WorkoutSummary,
  earlier: WorkoutSummary,
): SummaryComparison {
  const before = topSlots(earlier)
  const topWeightDeltaKg = new Map<string, number>()
  const topRepsDelta = new Map<string, number>()
  for (const [exerciseId, slots] of topSlots(current)) {
    const others = before.get(exerciseId) ?? []
    const pairs =
      slots.length === others.length
        ? slots.map((slot, index) => [slot, others[index]] as const)
        : [[heaviest(slots), heaviest(others)] as const]
    for (const [slot, other] of pairs) {
      if (slot === undefined || other === undefined) continue
      topWeightDeltaKg.set(slot.slotId, slot.topKg - other.topKg)
      if (slot.topKg === other.topKg) topRepsDelta.set(slot.slotId, slot.topReps - other.topReps)
    }
  }
  return {
    volumeChange:
      earlier.volumeKg > 0 ? (current.volumeKg - earlier.volumeKg) / earlier.volumeKg : null,
    topWeightDeltaKg,
    topRepsDelta,
  }
}

interface TopSlot {
  slotId: string
  topKg: number
  topReps: number
}

// Each exercise's slots that have a top set, in order.
function topSlots({ exercises }: WorkoutSummary): Map<string, TopSlot[]> {
  const found = new Map<string, TopSlot[]>()
  for (const { slot, topSet } of exercises) {
    if (topSet === null) continue
    const slots = found.get(slot.exerciseId) ?? []
    found.set(slot.exerciseId, [
      ...slots,
      { slotId: slot.id, topKg: topSet.weightKg, topReps: topSet.reps },
    ])
  }
  return found
}

function heaviest(slots: readonly TopSlot[]): TopSlot | undefined {
  return slots.toSorted((a, b) => b.topKg - a.topKg || b.topReps - a.topReps)[0]
}

export interface WorkoutSummaryEntry {
  workout: Workout
  summary: WorkoutSummary
}

// The history list: each finished workout with at least one completed set,
// newest first. As on its
// own summary, a workout's records count against the live workouts that
// started before it, so the record counts match the detail screen.
export function summarizeHistory(input: {
  workouts: readonly Workout[]
  slots: readonly WorkoutExercise[]
  sets: readonly WorkoutSet[]
  load: LoadRules
}): WorkoutSummaryEntry[] {
  const byWorkout = <T extends { workoutId: string }>(rows: readonly T[]) => {
    const groups = new Map<string, T[]>()
    for (const row of rows) {
      const group = groups.get(row.workoutId)
      if (group === undefined) groups.set(row.workoutId, [row])
      else group.push(row)
    }
    return groups
  }
  const slots = byWorkout(input.slots)
  const sets = byWorkout(input.sets.filter((set) => set.deletedAt === null))
  const book = recordBook(input.load)
  const entries: WorkoutSummaryEntry[] = []
  const workouts = input.workouts
    .filter((workout) => workout.deletedAt === null)
    .toSorted((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
  for (const workout of workouts) {
    const own = sets.get(workout.id) ?? []
    // An unfinished workout is not listed, but later ones still have to beat it.
    const records = book.add(own)
    if (workout.endedAt === null) continue
    const summary = summarize({
      workout,
      slots: slots.get(workout.id) ?? [],
      sets: own,
      records,
      load: input.load,
    })
    if (summary.setsDone > 0) entries.push({ workout, summary })
  }
  return entries.reverse()
}

/**
 * Whether the app saw the workout happen. One logged afterwards (M1-34) starts
 * and ends at the same instant, which only places it on its day: its start time
 * and length are unknown.
 */
export function hasClock(workout: Pick<Workout, 'startedAt' | 'endedAt'>): boolean {
  return workout.endedAt === null || Date.parse(workout.endedAt) !== Date.parse(workout.startedAt)
}

// From the start to the finish; but a finish more than
// `domainConfig.forgottenFinishS` after the last completed set means the
// workout was left open, so it ends at that set instead.
function durationS(workout: Workout, done: readonly WorkoutSet[]): number | null {
  if (workout.endedAt === null || !hasClock(workout)) return null
  const started = Date.parse(workout.startedAt)
  const ended = Date.parse(workout.endedAt)
  const lastSet = Math.max(...done.map((set) => Date.parse(set.completedAt ?? '')))
  const end = ended - lastSet > domainConfig.forgottenFinishS * 1000 ? lastSet : ended
  return Math.round((end - started) / 1000)
}

/**
 * When a set added to a finished workout counts as done. Nobody timed it, so it
 * takes the time of a set that was: the last one done of its exercise, else of
 * the workout, else the workout's start. The workout keeps its length, and two
 * sets with the same time have no rest between them (`restGaps`). `sets` are
 * the workout's.
 */
export function loggedLaterAt(
  workout: Pick<Workout, 'startedAt'>,
  sets: readonly WorkoutSet[],
  { workoutExerciseId }: Pick<WorkoutSet, 'workoutExerciseId'>,
): string {
  const latest = (among: readonly WorkoutSet[]) =>
    among
      .filter(isCompleted)
      .flatMap(({ completedAt }) => completedAt ?? [])
      .toSorted((a, b) => Date.parse(b) - Date.parse(a))[0]
  return (
    latest(sets.filter((set) => set.workoutExerciseId === workoutExerciseId)) ??
    latest(sets) ??
    workout.startedAt
  )
}

// Whether a workout is still going at `now`: not finished, and its last
// completed set (or its start, before the first set) less than
// `domainConfig.forgottenFinishS` ago. One left open longer was forgotten.
export function workoutRunning(
  workout: Pick<Workout, 'startedAt' | 'endedAt'>,
  completedAt: readonly string[],
  now: string,
): boolean {
  if (workout.endedAt !== null) return false
  const last = Math.max(Date.parse(workout.startedAt), ...completedAt.map((at) => Date.parse(at)))
  return Date.parse(now) - last < domainConfig.forgottenFinishS * 1000
}

// Each exercise's best set among `sets`, by exercise id: its heaviest working
// or failure set, most reps first among equal weights. `sets` are completed
// sets that are not deleted; an exercise with only warm-ups has no entry.
export function bestSets(sets: readonly WorkoutSet[]): Map<string, WorkoutSet> {
  const best = new Map<string, WorkoutSet>()
  for (const [exerciseId, own] of Map.groupBy(sets, (set) => set.exerciseId)) {
    const top = topSet(own)
    if (top !== null) best.set(exerciseId, top)
  }
  return best
}

/**
 * When each exercise was last trained, by exercise id: the instant of its
 * latest completed set. `sets` are not deleted; an exercise with only warm-ups
 * has no entry, as in `bestSets`.
 */
export function lastTrained(sets: readonly WorkoutSet[]): Map<string, string> {
  const last = new Map<string, string>()
  for (const { exerciseId, completedAt } of withoutWarmUps(sets)) {
    if (completedAt !== null && completedAt > (last.get(exerciseId) ?? '')) {
      last.set(exerciseId, completedAt)
    }
  }
  return last
}

// The heaviest set, then the most reps; for a timed set (0 reps) the longest
// time, then the furthest distance, so a hold's top set is its heaviest load
// held longest and a cardio exercise's is its longest bout.
function topSet(sets: readonly WorkoutSet[]): WorkoutSet | null {
  const order = (set: WorkoutSet) => [
    set.weightKg,
    set.reps,
    set.durationS ?? 0,
    set.distanceM ?? 0,
  ]
  const beats = (set: WorkoutSet, best: WorkoutSet) => {
    const [a, b] = [order(set), order(best)]
    const differs = a.findIndex((value, i) => value !== b[i])
    return differs !== -1 && (a[differs] ?? 0) > (b[differs] ?? 0)
  }
  return sets
    .filter((set) => set.kind === 'working' || set.kind === 'failure')
    .reduce<WorkoutSet | null>(
      (best, set) => (best === null || beats(set, best) ? set : best),
      null,
    )
}

// What the strength chart plots for one exercise ("Progress charts" in
// docs/design/progress.md): the estimated 1RM, the heaviest set, or, for a
// bodyweight exercise, the most reps.
export type StrengthMeasure = 'e1rm' | 'heaviest' | 'reps'

export interface StrengthPoint {
  workoutId: string
  localDate: LocalDate
  // The workout's best set of the exercise by the measure.
  set: WorkoutSet
  // In kg for e1rm and heaviest, in reps for reps.
  value: number
  // Whether the workout holds the exercise's new record, as
  // `findPersonalRecords` finds it: by the estimated 1RM, also on the chart of
  // the heaviest set, or by reps when those are measured.
  record: boolean
}

// One point per workout that has a counted set of `exerciseId`, oldest first:
// that workout's best set by `measure`. Counted sets are completed working or
// failure sets with at least one rep, as for records; deleted workouts and
// sets are skipped. A workout still in progress counts with the sets done so far.
export function strengthHistory(input: {
  exerciseId: string
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
  measure: StrengthMeasure
}): StrengthPoint[] {
  const { exerciseId, measure } = input
  const best = new Map<string, { set: WorkoutSet; value: readonly [number, number] }>()
  for (const set of input.sets) {
    if (
      set.exerciseId !== exerciseId ||
      set.deletedAt !== null ||
      set.completedAt === null ||
      (set.kind !== 'working' && set.kind !== 'failure') ||
      set.reps < 1
    ) {
      continue
    }
    const value = measured(set, measure)
    if (value === null) continue
    const current = best.get(set.workoutId)
    if (current === undefined || beatsMeasured(value, current.value)) {
      best.set(set.workoutId, { set, value })
    }
  }
  const byEstimate =
    measure === 'heaviest'
      ? new Set(
          strengthHistory({ ...input, measure: 'e1rm' })
            .filter(({ record }) => record)
            .map(({ workoutId }) => workoutId),
        )
      : null
  let highest = -Infinity
  return input.workouts
    .filter((workout) => workout.deletedAt === null && best.has(workout.id))
    .toSorted((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
    .flatMap((workout, index) => {
      const top = best.get(workout.id)
      if (top === undefined) return []
      const value = top.value[0]
      const record = byEstimate?.has(workout.id) ?? (index > 0 && value > highest)
      highest = Math.max(highest, value)
      return [{ workoutId: workout.id, localDate: workout.localDate, set: top.set, value, record }]
    })
}
