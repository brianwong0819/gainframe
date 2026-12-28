import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { domainConfig } from '../config.ts'
import type { Exercise, LogType } from '../schemas/exercise.ts'
import type { SetKind, Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'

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
function onlyWarmedUp(sets: readonly WorkoutSet[]): boolean {
  const done = sets.filter(isDone)
  return done.length > 0 && withoutWarmUps(done).length === 0
}

// The planned sets of a workout and how many of them were done.
export interface PlannedSets {
  done: number
  total: number
}

// The planned sets of a workout cut short: ended with less than
// `domainConfig.cutShortShare` of them done, or with nothing but warm-ups; null
// for any other. Such a workout is no round of its plan day: the day is offered
// again and nothing is compared with it. `slots` and `sets` are the workout's,
// the sets not done included. A lighter week needs no case of its own, since
// its workouts hold only the sets it plans. Counted are the sets of the slots
// that came from the plan (they carry its rep range), warm-ups aside: an
// exercise added by hand neither makes up for planned sets nor adds to them.
export function cutShort(
  slots: readonly WorkoutExercise[],
  sets: readonly WorkoutSet[],
): PlannedSets | null {
  const fromPlan = new Set(
    slots.filter((slot) => slot.deletedAt === null && slot.repsMin !== null).map(({ id }) => id),
  )
  const planned = withoutWarmUps(sets).filter(
    (set) => set.deletedAt === null && fromPlan.has(set.workoutExerciseId),
  )
  const count = { done: planned.filter(isDone).length, total: planned.length }
  const short = count.done < count.total * domainConfig.cutShortShare
  return short || onlyWarmedUp(sets) ? count : null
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
// done before starts from `domainConfig.firstSet` at `firstKg` (`firstWeightKg`). `current` is the slot's sets
// in position order, deleted ones excluded. Warm-ups are left out on both
// sides: a plan day's sets are working sets, and a warm-up of last time must
// not take the place of one (today's are offered anew, `warmUpOffer`).
export function nextSetValues(
  previous: readonly WorkoutSet[],
  current: readonly WorkoutSet[],
  firstKg: number = domainConfig.firstSet.weightKg,
): SetValues {
  const last = withoutWarmUps(previous)
  const mine = withoutWarmUps(current)
  const source = last[mine.length] ?? mine.at(-1) ?? last.at(-1)
  if (source === undefined) {
    return { kind: 'working', ...domainConfig.firstSet, weightKg: firstKg }
  }
  return { kind: source.kind, weightKg: source.weightKg, reps: source.reps }
}

// The sets that take the weight of a set just completed: the later sets of its
// slot that are not done and still at `firstKg`, the weight a set starts at
// when the exercise was never done (`firstWeightKg`). A plan day lays
// out all its sets before any weight is known, so without this each set of a
// new exercise is typed again. A set that already has a weight, from last time
// or typed by the user, is never changed, and a warm-up's weight is not the
// one to lift. `slotSets` are the slot's live sets.
export function setsTakingWeight(
  done: WorkoutSet,
  slotSets: readonly WorkoutSet[],
  firstKg: number = domainConfig.firstSet.weightKg,
): WorkoutSet[] {
  if (done.weightKg === firstKg || done.kind === 'warmup') return []
  return slotSets.filter(
    (set) => set.position > done.position && set.completedAt === null && set.weightKg === firstKg,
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

// What a record is by, one per exercise: 'e1rm', a higher estimated 1RM; for a
// bodyweight exercise 'reps', more reps in one set, since the estimated 1RM of
// the added load alone means nothing; for a timed set 'hold', a longer time
// (M1-14).
export type RecordKind = 'e1rm' | 'reps' | 'hold'

// A set's value by `measure`, then the figure that decides between equal
// values; null for a set the measure cannot use (an e1RM above
// `domainConfig.e1rmMaxReps`).
export function measured(
  set: WorkoutSet,
  measure: RecordKind | 'heaviest',
): readonly [number, number] | null {
  switch (measure) {
    case 'e1rm': {
      const e1rm = estimateOneRepMax(set.weightKg, set.reps)
      return e1rm === null || e1rm <= 0 ? null : [e1rm, set.reps]
    }
    case 'heaviest':
      return [set.weightKg, set.reps]
    case 'reps':
      return [set.reps, set.weightKg]
    case 'hold':
      return set.durationS === null ? null : [set.durationS, set.weightKg]
  }
}

export function beatsMeasured(
  [value, tie]: readonly [number, number],
  [bestValue, bestTie]: readonly [number, number],
): boolean {
  return value > bestValue || (value === bestValue && tie > bestTie)
}

// The sets of the workout `current` that hold a new record, with its kind: an
// exercise's best set of the workout, when it beats every set of `history`, the
// earlier workouts' sets. So an exercise has at most one record a workout, the
// one its strength chart marks (`strengthHistory`). Warm-up and drop sets never
// count, nor do cardio sets and those above `domainConfig.e1rmMaxReps` of a
// loaded exercise; an exercise with no counted history has no record, so a
// first workout is not a wall of PRs.
export function findPersonalRecords(
  current: readonly WorkoutSet[],
  history: readonly WorkoutSet[],
  rules: RecordRules,
): Map<string, RecordKind> {
  const book = recordBook(rules)
  book.add(history)
  return book.add(current)
}

type RecordRules = Pick<LoadRules, 'isBodyweight' | 'isCardio'>

export interface RecordBook {
  // Enters a workout's sets, the earliest workout first, and returns the
  // records among them (see `findPersonalRecords`).
  add: (sets: readonly WorkoutSet[]) => Map<string, RecordKind>
  // The records `add` would return, without entering the sets: for a workout
  // in progress, checked again after every change.
  check: (sets: readonly WorkoutSet[]) => Map<string, RecordKind>
}

/**
 * The records so far, for walking a log from its first workout to its last. A
 * workout is compared with the best value kept for each exercise rather than
 * with every earlier set, so a long log takes time in proportion to its length
 * (L-092).
 */
export function recordBook(rules: RecordRules): RecordBook {
  const counts = (set: WorkoutSet) =>
    isDone(set) &&
    countsTowardRecords(set.kind) &&
    (isWeightReps(set) ? set.reps > 0 : !rules.isCardio(set.exerciseId))
  const kindOf = (set: WorkoutSet): RecordKind => {
    if (!isWeightReps(set)) return 'hold'
    return rules.isBodyweight(set.exerciseId) ? 'reps' : 'e1rm'
  }
  // By exercise and kind.
  const bests = new Map<string, number>()

  // The best set of each exercise and kind.
  function topsOf(sets: readonly WorkoutSet[]) {
    const ordered = sets
      .filter(counts)
      .toSorted((a, b) => Date.parse(a.completedAt ?? '') - Date.parse(b.completedAt ?? ''))
    const tops = new Map<
      string,
      { set: WorkoutSet; kind: RecordKind; value: readonly [number, number] }
    >()
    for (const set of ordered) {
      const kind = kindOf(set)
      const value = measured(set, kind)
      if (value === null) continue
      const key = `${set.exerciseId} ${kind}`
      const top = tops.get(key)
      if (top === undefined || beatsMeasured(value, top.value)) tops.set(key, { set, kind, value })
    }
    return tops
  }

  function recordsAmong(tops: ReturnType<typeof topsOf>): Map<string, RecordKind> {
    const records = new Map<string, RecordKind>()
    for (const [key, { set, kind, value }] of tops) {
      const best = bests.get(key)
      if (best !== undefined && value[0] > best) records.set(set.id, kind)
    }
    return records
  }

  return {
    add: (sets) => {
      const tops = topsOf(sets)
      const records = recordsAmong(tops)
      for (const [key, { value }] of tops) bests.set(key, Math.max(bests.get(key) ?? 0, value[0]))
      return records
    },
    check: (sets) => recordsAmong(topsOf(sets)),
  }
}
