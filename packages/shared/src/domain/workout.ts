import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import type { Exercise, LogType } from '../schemas/exercise.ts'
import type { SetKind, Workout, WorkoutSet } from '../schemas/workout.ts'

// Warm-ups are excluded everywhere; drop sets add volume but are too fatigued to
// stand as records.
function countsTowardVolume(kind: SetKind): boolean {
  switch (kind) {
    case 'warmup':
      return false
    case 'working':
    case 'drop':
    case 'failure':
      return true
  }
}

function countsTowardRecords(kind: SetKind): boolean {
  switch (kind) {
    case 'warmup':
    case 'drop':
      return false
    case 'working':
    case 'failure':
      return true
  }
}

function isDone(set: WorkoutSet): boolean {
  return set.deletedAt === null && set.completedAt !== null
}

// A weight-and-reps set, read from the set itself rather than its exercise, so
// a set keeps its meaning if the exercise's log type is changed later. Volume,
// best weights and records count only these; the estimated 1RM, the strength
// chart and the plateau rules already need at least one rep, which a timed or
// cardio set never has.
function isWeightReps(set: WorkoutSet): boolean {
  return set.durationS === null
}

// Whether a set holds the values its exercise's log type records (M1-14): a
// weight-and-reps set has no time and none of the cardio figures (distance,
// level, energy, heart rate, incline, floors); a timed set has a time, 0 reps
// and none of the cardio figures; a cardio set has a time, 0 kg and 0 reps.
export function setFitsLogType(
  set: Pick<
    WorkoutSet,
    | 'weightKg'
    | 'reps'
    | 'durationS'
    | 'distanceM'
    | 'level'
    | 'energyKcal'
    | 'avgHeartRateBpm'
    | 'inclinePct'
    | 'floors'
  >,
  logType: LogType,
): boolean {
  const { durationS } = set
  const noCardio = [
    set.distanceM,
    set.level,
    set.energyKcal,
    set.avgHeartRateBpm,
    set.inclinePct,
    set.floors,
  ].every((value) => value === null)
  switch (logType) {
    case 'weight_reps':
      return durationS === null && noCardio
    case 'duration':
      return durationS !== null && set.reps === 0 && noCardio
    case 'cardio':
      return durationS !== null && set.reps === 0 && set.weightKg === 0
  }
}

// The log type of a built-in or custom exercise; a built-in entry leaves it out
// for weight and reps.
export function exerciseLogType(exercise: { logType?: LogType | undefined }): LogType {
  return exercise.logType ?? 'weight_reps'
}

// Estimated one-rep max (Epley: weight × (1 + reps / 30)), in kg. A single is its
// own 1RM. Null for 0 reps or more reps than `domainConfig.e1rmMaxReps`.
export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (reps < 1 || reps > domainConfig.e1rmMaxReps) return null
  if (reps === 1) return weightKg
  return weightKg * (1 + reps / 30)
}

// How the load of a set is counted. A bodyweight exercise stores only the added
// load in `weightKg`; its volume adds `bodyWeightKg` when the user's body weight
// is known (M4-02) and counts the added load alone until then.
export interface LoadRules {
  isBodyweight: (exerciseId: string) => boolean
  // Cardio sets have no record (M1-14); a hold's is its longest time.
  isCardio: (exerciseId: string) => boolean
  bodyWeightKg: number | null
}

const builtInBodyweight = BUILT_IN_EXERCISES.filter(
  ({ equipment }) => equipment === 'bodyweight',
).map(({ id }) => id)

const builtInCardio = BUILT_IN_EXERCISES.filter(
  (exercise) => exerciseLogType(exercise) === 'cardio',
).map(({ id }) => id)

// Which exercises are bodyweight or cardio, built-in or custom (`custom`
// includes deleted ones, since past workouts keep them). The body weight is
// not counted yet.
export function loadRules(custom: readonly Exercise[]): LoadRules {
  const bodyweight = new Set([
    ...builtInBodyweight,
    ...custom.filter(({ equipment }) => equipment === 'bodyweight').map(({ id }) => id),
  ])
  const cardio = new Set([
    ...builtInCardio,
    ...custom.filter((exercise) => exerciseLogType(exercise) === 'cardio').map(({ id }) => id),
  ])
  return {
    isBodyweight: (exerciseId) => bodyweight.has(exerciseId),
    isCardio: (exerciseId) => cardio.has(exerciseId),
    bodyWeightKg: null,
  }
}

// Total load × reps of completed, non-deleted sets, warm-ups excluded, in kg.
export function totalVolumeKg(sets: readonly WorkoutSet[], rules: LoadRules): number {
  return sets
    .filter((set) => isDone(set) && isWeightReps(set) && countsTowardVolume(set.kind))
    .reduce((sum, set) => {
      const bodyKg = rules.isBodyweight(set.exerciseId) ? (rules.bodyWeightKg ?? 0) : 0
      return sum + (set.weightKg + bodyKg) * set.reps
    }, 0)
}

// The completed sets of `exerciseId` from the latest workout that started before
// `before` (an instant), slot by slot in the order the slots were begun, each in
// position order; empty if there is none. Deleted workouts and sets are skipped,
// and so are workouts with no completed set of it or only warm-ups.
export function previousPerformance(input: {
  exerciseId: string
  before: string
  workouts: readonly Workout[]
  sets: readonly WorkoutSet[]
}): WorkoutSet[] {
  const cutoff = Date.parse(input.before)
  const setsByWorkout = new Map<string, WorkoutSet[]>()
  for (const set of input.sets) {
    if (set.exerciseId !== input.exerciseId || !isDone(set)) continue
    const list = setsByWorkout.get(set.workoutId) ?? []
    list.push(set)
    setsByWorkout.set(set.workoutId, list)
  }
  const lifted = (workoutId: string) =>
    withoutWarmUps(setsByWorkout.get(workoutId) ?? []).length > 0
  const latest = input.workouts
    .filter(
      (workout) =>
        workout.deletedAt === null && Date.parse(workout.startedAt) < cutoff && lifted(workout.id),
    )
    .reduce<Workout | null>(
      (best, workout) =>
        best === null || Date.parse(workout.startedAt) > Date.parse(best.startedAt)
          ? workout
          : best,
      null,
    )
  if (latest === null) return []
  // Positions count within a slot, so two slots of the exercise would mix.
  const bySlot = Map.groupBy(
    setsByWorkout.get(latest.id) ?? [],
    ({ workoutExerciseId }) => workoutExerciseId,
  )
  const begun = (sets: readonly WorkoutSet[]) =>
    Math.min(...sets.map(({ completedAt }) => Date.parse(completedAt ?? '')))
  return [...bySlot.values()]
    .toSorted((a, b) => begun(a) - begun(b))
    .flatMap((sets) => sets.toSorted((a, b) => a.position - b.position))
}

export function withoutWarmUps(sets: readonly WorkoutSet[]): WorkoutSet[] {
  return sets.filter(({ kind }) => kind !== 'warmup')
}

// Whether a workout was given up after its warm-up: warm-up sets done and no
// other. `sets` are the workout's.
export function onlyWarmedUp(sets: readonly WorkoutSet[]): boolean {
  const done = sets.filter(isDone)
  return done.length > 0 && withoutWarmUps(done).length === 0
}

export type SetValues = Pick<WorkoutSet, 'kind' | 'weightKg' | 'reps'>

// The heaviest weight of an exercise's completed working or failure sets, in kg
// (for a bodyweight exercise, the added load); null if there is none. The
// workout shows it beside the exercise as a target to beat.
export function bestWeightKg(sets: readonly WorkoutSet[]): number | null {
  return sets
    .filter((set) => isDone(set) && isWeightReps(set) && countsTowardRecords(set.kind))
    .reduce<number | null>((best, set) => Math.max(best ?? 0, set.weightKg), null)
}

// Values for the next set of an exercise slot. The Nth set takes the Nth set of
// last time (`previous`, from `previousPerformance`); past last time's count it
// repeats the slot's own last set, then last time's last set; an exercise never
// done before starts from `domainConfig.firstSet`. `current` is the slot's sets
// in position order, deleted ones excluded. Warm-ups are left out on both
// sides: a plan day's sets are working sets, and a warm-up of last time must
// not take the place of one (today's are offered anew, `warmUpOffer`).
export function nextSetValues(
  previous: readonly WorkoutSet[],
  current: readonly WorkoutSet[],
): SetValues {
  const last = withoutWarmUps(previous)
  const mine = withoutWarmUps(current)
  const source = last[mine.length] ?? mine.at(-1) ?? last.at(-1)
  if (source === undefined) return { kind: 'working', ...domainConfig.firstSet }
  return { kind: source.kind, weightKg: source.weightKg, reps: source.reps }
}

// The sets that take the weight of a set just completed: the later sets of its
// slot that are not done and still at `domainConfig.firstSet.weightKg`, the
// weight a set starts at when the exercise was never done. A plan day lays
// out all its sets before any weight is known, so without this each set of a
// new exercise is typed again. A set that already has a weight, from last time
// or typed by the user, is never changed, and a warm-up's weight is not the
// one to lift. `slotSets` are the slot's live sets.
export function setsTakingWeight(done: WorkoutSet, slotSets: readonly WorkoutSet[]): WorkoutSet[] {
  const unset = domainConfig.firstSet.weightKg
  if (done.weightKg === unset || done.kind === 'warmup') return []
  return slotSets.filter(
    (set) => set.position > done.position && set.completedAt === null && set.weightKg === unset,
  )
}

// The sets that follow a done set whose weight is corrected (`before` is the
// set as stored before the edit): the later sets of its slot that are not done
// and still at the old weight, which they were most likely prefilled with or
// carried from it. A set with any other weight was chosen on purpose and is
// left alone; a warm-up is followed only by warm-ups. Nothing follows when the
// edited set is not done, because its later sets are then edited one by one in
// the set panel.
export function setsFollowingWeight(
  before: WorkoutSet,
  slotSets: readonly WorkoutSet[],
): WorkoutSet[] {
  if (before.completedAt === null) return []
  return slotSets.filter(
    (set) =>
      set.position > before.position &&
      set.completedAt === null &&
      set.weightKg === before.weightKg &&
      (before.kind !== 'warmup' || set.kind === 'warmup'),
  )
}

// e1rm: a higher estimated 1RM than any earlier set. reps: more reps than any
// earlier set at the same or a higher weight, which also covers sets above
// `domainConfig.e1rmMaxReps` (for a bodyweight exercise, the added load is the
// weight). hold: a longer time than any earlier hold at the same or a higher
// added load (M1-14).
export type RecordKind = 'e1rm' | 'reps' | 'hold'

// The sets in `current` that set a new record for their exercise, with the kinds
// they set, in that order. Each set is compared with every earlier counted set
// of the same kind (weight and reps, or timed): all of `history` plus the sets
// before it in `current` (by completion time). Warm-up and drop sets never
// count, nor do cardio sets; an exercise with no counted history has no
// records, so a first workout is not a wall of PRs. A bodyweight exercise has
// only rep records, since an e1RM of the added load alone means nothing.
export function findPersonalRecords(
  current: readonly WorkoutSet[],
  history: readonly WorkoutSet[],
  rules: RecordRules,
): Map<string, RecordKind[]> {
  const book = recordBook(rules)
  book.add(history)
  return book.add(current)
}

type RecordRules = Pick<LoadRules, 'isBodyweight' | 'isCardio'>

// The best of an exercise's sets so far: all a later set has to beat.
interface ExerciseBests {
  // Null until a set has an estimated 1RM.
  e1rm: number | null
  // The most reps and the longest hold at each weight, in kg.
  reps: Map<number, number>
  holdS: Map<number, number>
}

export interface RecordBook {
  // Enters the sets, oldest first, and returns the ones that beat every counted
  // set entered before them (see `findPersonalRecords`).
  add: (sets: readonly WorkoutSet[]) => Map<string, RecordKind[]>
}

/**
 * The records so far, for walking a log from its first workout to its last. A
 * set is compared with the bests kept for its exercise rather than with every
 * earlier set, so a long log takes time in proportion to its length (L-092).
 */
export function recordBook(rules: RecordRules): RecordBook {
  const counts = (set: WorkoutSet) =>
    isDone(set) &&
    countsTowardRecords(set.kind) &&
    (isWeightReps(set) ? set.reps > 0 : !rules.isCardio(set.exerciseId))
  const byExercise = new Map<string, ExerciseBests>()

  const enter = (set: WorkoutSet): RecordKind[] => {
    const bests = byExercise.get(set.exerciseId) ?? {
      e1rm: null,
      reps: new Map(),
      holdS: new Map(),
    }
    byExercise.set(set.exerciseId, bests)
    if (!isWeightReps(set)) {
      return raise(bests.holdS, set.weightKg, set.durationS ?? 0) ? ['hold'] : []
    }
    const kinds: RecordKind[] = []
    const e1rm = positiveE1rm(set)
    if (e1rm !== null) {
      // Needs an earlier e1RM to beat: sets above the rep limit have none.
      if (bests.e1rm !== null && e1rm > bests.e1rm && !rules.isBodyweight(set.exerciseId)) {
        kinds.push('e1rm')
      }
      bests.e1rm = Math.max(bests.e1rm ?? 0, e1rm)
    }
    if (raise(bests.reps, set.weightKg, set.reps)) kinds.push('reps')
    return kinds
  }

  return {
    add: (sets) => {
      const ordered = sets
        .filter(counts)
        .toSorted((a, b) => Date.parse(a.completedAt ?? '') - Date.parse(b.completedAt ?? ''))
      const records = new Map<string, RecordKind[]>()
      for (const set of ordered) {
        const kinds = enter(set)
        if (kinds.length > 0) records.set(set.id, kinds)
      }
      return records
    },
  }
}

function positiveE1rm(set: WorkoutSet): number | null {
  const e1rm = estimateOneRepMax(set.weightKg, set.reps)
  return e1rm === null || e1rm <= 0 ? null : e1rm
}

// Enters `value` (reps or seconds) at `weightKg` into `best`; true when it is
// more than every earlier value at the same or a higher weight, and there was
// an earlier value at all.
function raise(best: Map<number, number>, weightKg: number, value: number): boolean {
  const beats =
    best.size > 0 && [...best].every(([weight, most]) => weight < weightKg || most < value)
  best.set(weightKg, Math.max(best.get(weightKg) ?? 0, value))
  return beats
}
