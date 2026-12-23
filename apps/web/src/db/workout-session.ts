import {
  adjustRestEnd,
  bestWeightKg,
  BUILT_IN_EXERCISES,
  type BuiltInExercise,
  type DatedPerformance,
  defaultRepRange,
  domainConfig,
  easeBack,
  easeBackHistory,
  type Equipment,
  type Exercise,
  exerciseBar,
  exerciseLogType,
  fromKg,
  inLighterWeek,
  leadingWarmUps,
  lighterSets,
  linkWithNext,
  type LocalDate,
  type LogType,
  moveItem,
  nextSetValues,
  nextTimedValues,
  performancesSinceBreak,
  previousPerformance,
  type Progression,
  progressedSets,
  progressionFor,
  type RepRange,
  restSlotAfter,
  setsFollowingWeight,
  setsTakingWeight,
  sharedValueChanges,
  supersetMembers,
  supersetValue,
  stepToGrid,
  swapCandidates,
  toKg,
  toLocalDate,
  unlinkFromNext,
  warmUpOffer,
  warmUpRestS,
  type WarmUpSlot,
  type WarmUpValues,
  weightStepFor,
  type WeightUnit,
  withoutWarmUps,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import { restResolver } from './exercise-rest'
import { createProgressionSettingStore } from './progression-settings'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { createWeightStepStore } from './weight-steps'
import { createBarWeightStore } from './bar-weights'
import { createWeightUnitStore } from './weight-units'

// One exercise slot of the active workout, as the screen shows it: its live sets
// in order, last time's completed sets of the same exercise, the heaviest
// weight of the exercise in earlier workouts (null if none), the completed
// sets of earlier workouts, which a set must beat to be a record, what
// earlier workouts suggest for today's sets (`progressionFor`), and the warm-up
// sets to offer (`warmUpOffer`).
export interface SlotState {
  slot: WorkoutExercise
  sets: WorkoutSet[]
  previous: WorkoutSet[]
  bestKg: number | null
  earlier: WorkoutSet[]
  progression: Progression | null
  warmUps: WarmUpValues[]
}

// `performances` are the exercise's completed sets in its latest workouts
// before this one, the latest first, and `regular` those since its last break
// that were not in a lighter week (or added weight in it), which the progression rule reads.
// `previous` is the first of `regular`, so half the sets are never taken for
// the usual ones; without any it is the latest performance.
interface ExerciseHistory {
  previous: WorkoutSet[]
  performances: DatedPerformance[]
  regular: DatedPerformance[]
  bestKg: number | null
  earlier: WorkoutSet[]
}

const builtIns = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))

// A slot's rep range from its plan; null for a slot added outside a plan.
function planRange(slot: WorkoutExercise): RepRange | null {
  return slot.repsMin !== null && slot.repsMax !== null
    ? { repsMin: slot.repsMin, repsMax: slot.repsMax }
    : null
}

// An exercise offered in place of a slot's, with the first working set of its
// last workout; null when it was never trained.
export interface SwapOption {
  exercise: BuiltInExercise | Exercise
  last: WorkoutSet | null
}

// What `undoSwap` needs to put a swap back: the slot that was swapped, whether
// it was removed (it had no completed set), the planned sets it lost, the new
// slot, and the superset partners' slots that took over their later rounds,
// with how far their sets' positions moved down. `leftSuperset` is true when
// the old slot left its superset with only its warm-ups done.
export interface ExerciseSwap {
  slot: WorkoutExercise
  slotRemoved: boolean
  leftSuperset: boolean
  sets: WorkoutSet[]
  newSlotId: string
  // The new exercise's first set.
  firstSetId: string
  splitSlots: { fromId: string; toId: string; shift: number }[]
}

export interface ActiveWorkoutState {
  workout: Workout
  // In a lighter week (M9-10).
  lighter: boolean
  slots: SlotState[]
}

const live = (row: { deletedAt: string | null }) => row.deletedAt === null

const noRest = { restStartedAt: null, restEndsAt: null } as const

// The round a slot starts at, from 0: a superset's later rounds keep their
// rounds as positions when a swap moves them to a slot of their own, so they
// are still set beside last time's sets of the same rounds. `sets` are all the
// slot's sets, deleted ones included.
function firstRound(sets: readonly WorkoutSet[]): number {
  return sets.length === 0 ? 0 : Math.min(...sets.map(({ position }) => position))
}

// Last time's sets from `round` on, at least its last one, to prefill from.
// Warm-ups are no rounds.
function setsFromRound(sets: readonly WorkoutSet[], round: number): readonly WorkoutSet[] {
  const counted = withoutWarmUps(sets)
  return round < counted.length ? counted.slice(round) : counted.slice(-1)
}

// The figures a weight-and-reps set does not have.
const noTimedValues = {
  durationS: null,
  distanceM: null,
  level: null,
  energyKcal: null,
  avgHeartRateBpm: null,
  inclinePct: null,
  floors: null,
} as const

function nextPosition(rows: readonly { position: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.position + 1), 0)
}

// The workout in progress and the writes that log it. Every change goes through
// the repositories, so each completed set is stored, with its outbox entry, the
// moment it is completed; iOS may end a backgrounded home-screen app at any time.
export function createWorkoutSession(
  db: GainframeDb,
  repos: Repositories,
  now: () => Date = () => new Date(),
) {
  const weightUnits = createWeightUnitStore(db, repos)
  const weightSteps = createWeightStepStore(db, repos)
  const barWeights = createBarWeightStore(db, repos)
  const progressionSettings = createProgressionSettingStore(db, repos)
  // The latest workout that has not ended. Only one is started at a time; if a
  // second ever appears (two devices after sync), the latest one is resumed.
  async function findActive(): Promise<Workout | undefined> {
    return db.workouts
      .orderBy('startedAt')
      .reverse()
      .filter((workout) => live(workout) && workout.endedAt === null)
      .first()
  }

  const isLighter = async (day: LocalDate) => inLighterWeek(await db.lighterWeeks.toArray(), day)

  // The completed sets of an exercise in its latest workouts and its best
  // weight, from the workouts other than `workout` that started before it.
  async function exerciseHistory(exerciseId: string, workout: Workout): Promise<ExerciseHistory> {
    const sets = await db.workoutSets.where('exerciseId').equals(exerciseId).filter(live).toArray()
    const workoutIds = [...new Set(sets.map((set) => set.workoutId))]
    const workouts = (await db.workouts.bulkGet(workoutIds))
      .filter((other) => other !== undefined)
      .filter((other) => other.id !== workout.id && other.startedAt < workout.startedAt)
    const earlierIds = new Set(workouts.map((other) => other.id))
    const earlier = sets.filter((set) => earlierIds.has(set.workoutId) && set.completedAt !== null)
    const performances: DatedPerformance[] = []
    const lighterWeeks = await db.lighterWeeks.toArray()
    const isRegular = ({ localDate }: DatedPerformance) => !inLighterWeek(lighterWeeks, localDate)
    let before = workout.startedAt
    const { missedWorkouts, topWorkoutsMax } = domainConfig.progression
    const count = Math.max(missedWorkouts, topWorkoutsMax, easeBackHistory())
    while (performances.filter(isRegular).length < count) {
      const performance = previousPerformance({ exerciseId, before, workouts, sets })
      const from = workouts.find(({ id }) => id === performance[0]?.workoutId)
      if (from === undefined) break
      performances.push({ localDate: from.localDate, sets: performance })
      before = from.startedAt
    }
    const since = performancesSinceBreak(performances, workout.localDate)
    const regular = since.filter(isRegular)
    // More weight than before in a lighter week is the new weight.
    const [latest] = since
    if (latest !== undefined && latest !== regular[0] && regular[0] !== undefined) {
      const top = ({ sets }: DatedPerformance) => bestWeightKg(withoutWarmUps(sets)) ?? 0
      if (top(latest) > top(regular[0])) regular.unshift(latest)
    }
    return {
      previous: [...((regular[0] ?? performances[0])?.sets ?? [])],
      performances,
      regular,
      bestKg: bestWeightKg(earlier),
      earlier,
    }
  }

  // What a slot's earlier workouts suggest for its sets today, in the
  // exercise's unit and with the user's weight step for its equipment. The
  // user's setting turns off adding weight, not the lighter start after a break.
  // A lighter week keeps the last weight.
  async function slotProgression(
    slot: WorkoutExercise,
    history: ExerciseHistory,
    today: LocalDate,
  ): Promise<Progression | null> {
    if (history.performances.length === 0) return null
    const { equipment, logType } = await exerciseFacts(slot.exerciseId)
    if (logType !== 'weight_reps') return null
    const unit = (await weightUnits.all()).get(slot.exerciseId) ?? 'kg'
    const exercise = {
      range: planRange(slot),
      bodyweight: equipment === 'bodyweight',
      step: weightStepFor(equipment, unit, await weightSteps.all()),
      unit,
    }
    const back = easeBack({ ...exercise, performances: history.performances, today })
    // The climb back waits during the week; only a first workout after the
    // break still starts lighter.
    if (await isLighter(today)) return back?.workout === 1 ? back : null
    if (back !== null) return back
    const setting = await progressionSettings.get()
    if (!setting.enabled) return null
    return progressionFor({
      ...exercise,
      performances: history.regular.map(({ sets }) => sets),
      topWorkouts: setting.topWorkouts,
    })
  }

  // A built-in or custom exercise's equipment and log type; an exercise that
  // cannot be found counts as other equipment logged with weight and reps.
  async function exerciseFacts(
    exerciseId: string,
  ): Promise<{ equipment: Equipment; logType: LogType }> {
    const exercise = builtIns.get(exerciseId) ?? (await db.exercises.get(exerciseId))
    return {
      equipment: exercise?.equipment ?? 'other',
      logType: exercise === undefined ? 'weight_reps' : exerciseLogType(exercise),
    }
  }

  // The warm-up sets to offer for each of the workout's slots, given in order.
  async function warmUpOffers(
    slots: readonly { slot: WorkoutExercise; sets: readonly WorkoutSet[] }[],
  ): Promise<WarmUpValues[][]> {
    const units = await weightUnits.all()
    const steps = await weightSteps.all()
    const bars = await barWeights.all()
    const all: WarmUpSlot[] = []
    for (const { slot, sets } of slots) {
      const exercise = builtIns.get(slot.exerciseId) ?? (await db.exercises.get(slot.exerciseId))
      // An exercise that cannot be found has no muscle to warm up.
      all.push({
        exercise: exercise ?? { id: slot.exerciseId, muscle: 'full_body', equipment: 'other' },
        sets: exercise === undefined ? [] : sets,
      })
    }
    return all.map(({ exercise }, index) => {
      const unit = units.get(exercise.id) ?? 'kg'
      const step = weightStepFor(exercise.equipment, unit, steps)
      const bar = exerciseBar(exercise.id, exercise, unit, bars)?.weight ?? 0
      return warmUpOffer({ slots: all, index, unit, step, bar })
    })
  }

  // The workout's live slots in order, each with its live sets in order.
  async function orderedSlots(
    workoutId: string,
  ): Promise<{ slot: WorkoutExercise; sets: WorkoutSet[] }[]> {
    const slots = (await liveSlots(workoutId)).toSorted((a, b) => a.position - b.position)
    const sets = await db.workoutSets.where('workoutId').equals(workoutId).filter(live).toArray()
    return slots.map((slot) => ({
      slot,
      sets: sets
        .filter((set) => set.workoutExerciseId === slot.id)
        .toSorted((a, b) => a.position - b.position),
    }))
  }

  async function slotSets(slotId: string): Promise<WorkoutSet[]> {
    const sets = await db.workoutSets.where('workoutExerciseId').equals(slotId).toArray()
    return sets.toSorted((a, b) => a.position - b.position)
  }

  // Writes a set's weight; a done set's later sets still at its old weight
  // follow it (`setsFollowingWeight`). Runs inside the caller's transaction.
  async function writeWeight(set: WorkoutSet, weightKg: number): Promise<WorkoutSet> {
    const followers = setsFollowingWeight(set, (await slotSets(set.workoutExerciseId)).filter(live))
    for (const { id } of followers) await repos.workoutSets.update(id, { weightKg })
    return repos.workoutSets.update(set.id, { weightKg })
  }

  // A set starts from last time's, after the progression: one step heavier
  // at the bottom of the rep range when every working set reached the top in
  // enough workouts in a row, or with more reps for a bodyweight exercise;
  // lighter after a break (`easeBack`);
  // otherwise last time's weight and reps, so the user repeats or beats them.
  // An exercise never done before starts at the low end of its plan's range.
  // A timed or cardio set starts from `nextTimedValues` instead.
  async function createSet(slot: WorkoutExercise, workout: Workout): Promise<WorkoutSet> {
    const all = await slotSets(slot.id)
    const history = await exerciseHistory(slot.exerciseId, workout)
    const { logType } = await exerciseFacts(slot.exerciseId)
    const slotFields = {
      workoutExerciseId: slot.id,
      workoutId: slot.workoutId,
      exerciseId: slot.exerciseId,
      position: nextPosition(all),
      rpe: null,
      completedAt: null,
    }
    if (logType !== 'weight_reps') {
      return repos.workoutSets.create({
        ...slotFields,
        ...nextTimedValues(
          logType,
          setsFromRound(history.previous, firstRound(all)),
          all.filter(live),
        ),
      })
    }
    const progression = await slotProgression(slot, history, workout.localDate)
    const start = progressedSets(
      history.previous,
      progression,
      planRange(slot) ?? defaultRepRange(),
    )
    const values = nextSetValues(setsFromRound(start, firstRound(all)), all.filter(live))
    return repos.workoutSets.create({
      ...slotFields,
      ...values,
      reps: withoutWarmUps(start).length > 0 ? values.reps : (slot.repsMin ?? values.reps),
      ...noTimedValues,
    })
  }

  async function getWorkout(id: string): Promise<Workout> {
    const workout = await repos.workouts.get(id)
    if (workout === undefined) throw new Error(`No workout ${id}`)
    return workout
  }

  async function getSlot(id: string): Promise<WorkoutExercise> {
    const slot = await repos.workoutExercises.get(id)
    if (slot === undefined) throw new Error(`No exercise slot ${id}`)
    return slot
  }

  async function getSet(id: string): Promise<WorkoutSet> {
    const set = await repos.workoutSets.get(id)
    if (set === undefined) throw new Error(`No set ${id}`)
    return set
  }

  const writeTables = [db.workouts, db.workoutExercises, db.workoutSets, db.outbox]
  // The tables `createSet` reads besides those it writes.
  const prefillTables = [
    ...writeTables,
    db.exercises,
    db.exerciseUnits,
    db.weightSteps,
    db.exerciseBars,
    db.progressionSettings,
    db.lighterWeeks,
  ]

  // The rest after a set of `slot`, in seconds (0 for none). A cardio
  // machine needs no rest timer (M1-14): the next set, if any, starts when
  // the user is ready.
  async function restAfter(slot: WorkoutExercise): Promise<number> {
    if ((await exerciseFacts(slot.exerciseId)).logType === 'cardio') return 0
    return (await restResolver(db.exercises))(slot)
  }

  async function liveSlots(workoutId: string): Promise<WorkoutExercise[]> {
    return db.workoutExercises.where('workoutId').equals(workoutId).filter(live).toArray()
  }

  async function clearRest(workout: Workout): Promise<Workout> {
    if (workout.restStartedAt === null) return workout
    return repos.workouts.update(workout.id, noRest)
  }

  return {
    findActive,

    // Everything the active workout screen shows; null when no workout is open.
    async loadActive(): Promise<ActiveWorkoutState | null> {
      const workout = await findActive()
      if (workout === undefined) return null
      const slots = await orderedSlots(workout.id)
      const allSets = await db.workoutSets.where('workoutId').equals(workout.id).toArray()
      const offers = await warmUpOffers(slots)
      const histories = new Map<string, ExerciseHistory>()
      const states: SlotState[] = []
      for (const [index, { slot, sets }] of slots.entries()) {
        const history =
          histories.get(slot.exerciseId) ?? (await exerciseHistory(slot.exerciseId, workout))
        histories.set(slot.exerciseId, history)
        const round = firstRound(allSets.filter((set) => set.workoutExerciseId === slot.id))
        states.push({
          slot,
          sets,
          previous: round === 0 ? history.previous : withoutWarmUps(history.previous).slice(round),
          bestKg: history.bestKg,
          earlier: history.earlier,
          progression: await slotProgression(slot, history, workout.localDate),
          warmUps: offers[index] ?? [],
        })
      }
      return { workout, lighter: await isLighter(workout.localDate), slots: states }
    },

    // Resumes the workout in progress, or starts an empty one.
    async start(timeZone: string): Promise<Workout> {
      return db.transaction('rw', db.workouts, db.outbox, async () => {
        const active = await findActive()
        if (active !== undefined) return active
        const startedAt = now().toISOString()
        return repos.workouts.create({
          startedAt,
          endedAt: null,
          planDayId: null,
          localDate: toLocalDate(startedAt, timeZone),
          note: null,
          ...noRest,
        })
      })
    },

    // Resumes the workout in progress, or starts one from a plan day: its
    // exercises in order, each with its target number of sets (half of them in
    // a lighter week), prefilled.
    async startFromPlanDay(dayId: string, timeZone: string): Promise<Workout> {
      const tables = [...prefillTables, db.planDays, db.planItems]
      return db.transaction('rw', tables, async () => {
        const active = await findActive()
        if (active !== undefined) return active
        const day = await repos.planDays.get(dayId)
        if (day === undefined) throw new Error(`No plan day ${dayId}`)
        const items = await db.planItems.where('planDayId').equals(dayId).filter(live).toArray()
        const startedAt = now().toISOString()
        const workout = await repos.workouts.create({
          startedAt,
          endedAt: null,
          planDayId: dayId,
          localDate: toLocalDate(startedAt, timeZone),
          note: null,
          ...noRest,
        })
        const lighter = await isLighter(workout.localDate)
        const ordered = items.toSorted((a, b) => a.position - b.position)
        for (const [position, item] of ordered.entries()) {
          const slot = await repos.workoutExercises.create({
            workoutId: workout.id,
            exerciseId: item.exerciseId,
            position,
            supersetGroup: item.supersetGroup,
            note: null,
            repsMin: item.repsMin,
            repsMax: item.repsMax,
            restS: item.restS,
            planNote: item.note,
          })
          const sets = lighter ? lighterSets(item.targetSets) : item.targetSets
          for (let n = 0; n < sets; n += 1) await createSet(slot, workout)
        }
        return workout
      })
    },

    // Appends an exercise to the workout with its first set, prefilled.
    async addExercise(workoutId: string, exerciseId: string): Promise<WorkoutExercise> {
      return db.transaction('rw', prefillTables, async () => {
        const workout = await getWorkout(workoutId)
        const slots = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
        const slot = await repos.workoutExercises.create({
          workoutId,
          exerciseId,
          position: nextPosition(slots),
          supersetGroup: null,
          note: null,
          repsMin: null,
          repsMax: null,
          restS: null,
          planNote: null,
        })
        await createSet(slot, workout)
        return slot
      })
    },

    // Appends a set to an exercise slot, prefilled. In a superset it appends a
    // round, a set to every member, so the members keep the same number of
    // sets; returns the first member's new set, where the round starts.
    async addSet(slotId: string): Promise<WorkoutSet> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const workout = await getWorkout(slot.workoutId)
        const added: WorkoutSet[] = []
        for (const member of supersetMembers(await liveSlots(workout.id), slotId)) {
          added.push(await createSet(member, workout))
        }
        const [first] = added
        if (first === undefined) throw new Error(`No live exercise slot ${slotId}`)
        return first
      })
    },

    // Puts the offered warm-up sets before a slot's first set (M9-09); does
    // nothing when there is no offer any more, so a double tap adds them once.
    // Returns the first one added.
    async addWarmUps(slotId: string): Promise<WorkoutSet | null> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const slots = await orderedSlots(slot.workoutId)
        const index = slots.findIndex((other) => other.slot.id === slotId)
        const offer = (await warmUpOffers(slots))[index] ?? []
        const start = firstRound(await slotSets(slotId))
        for (const { id, position } of offer.length === 0 ? [] : (slots[index]?.sets ?? [])) {
          await repos.workoutSets.update(id, { position: position + offer.length })
        }
        const added: WorkoutSet[] = []
        for (const [n, values] of offer.entries()) {
          const set = await repos.workoutSets.create({
            workoutExerciseId: slotId,
            workoutId: slot.workoutId,
            exerciseId: slot.exerciseId,
            position: start + n,
            kind: 'warmup',
            ...values,
            rpe: null,
            completedAt: null,
            ...noTimedValues,
          })
          added.push(set)
        }
        return added[0] ?? null
      })
    },

    // Takes a slot's warm-up sets not done yet out again.
    async removeWarmUps(slotId: string): Promise<void> {
      await db.transaction('rw', db.workoutSets, db.outbox, async () => {
        for (const { id, kind, completedAt } of (await slotSets(slotId)).filter(live)) {
          if (kind === 'warmup' && completedAt === null) await repos.workoutSets.remove(id)
        }
      })
    },

    // Moves a set's weight or reps by `delta`, never below 0, reading the stored
    // value in the same transaction so quick taps all count.
    async stepReps(setId: string, delta: number): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () => {
        const set = await getSet(setId)
        return repos.workoutSets.update(setId, { reps: Math.max(0, set.reps + delta) })
      })
    },

    // Steps the weight as shown in `unit` to the next multiple of `step`, so
    // taps land on whole steps (45, 50, 55 lb; 5, 7.5, 10 kg) even from a weight
    // converted from the other unit. A done set's later sets follow it, as with
    // `setWeight`.
    async stepWeight(
      setId: string,
      step: number,
      direction: -1 | 1,
      unit: WeightUnit,
    ): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () => {
        const set = await getSet(setId)
        return writeWeight(set, toKg(stepToGrid(fromKg(set.weightKg, unit), step, direction), unit))
      })
    },

    // Changes a timed or cardio set's time, distance, level or machine figures
    // from its stored values (`stepClock`, `stepDistance`, `stepLevel`,
    // `stepCardioExtra`), read in the same
    // transaction so quick taps all count.
    async adjustSet(
      setId: string,
      change: (
        set: WorkoutSet,
      ) => Partial<
        Pick<
          WorkoutSet,
          | 'durationS'
          | 'distanceM'
          | 'level'
          | 'avgHeartRateBpm'
          | 'inclinePct'
          | 'floors'
          | 'energyKcal'
        >
      >,
    ): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () =>
        repos.workoutSets.update(setId, change(await getSet(setId))),
      )
    },

    // Stores a typed weight. When the set is done, its later sets not done yet
    // that are still at its old weight take the new one, so correcting a set
    // ticked at the wrong weight also fixes the sets prefilled from it.
    async setWeight(setId: string, weightKg: number): Promise<WorkoutSet> {
      return db.transaction('rw', db.workoutSets, db.outbox, async () =>
        writeWeight(await getSet(setId), weightKg),
      )
    },

    // Completes a set and, in the same transaction, starts the rest after it:
    // the slot's rest, else the exercise's default. In a superset the rest
    // waits for the end of the round and takes the last member's rest. After a
    // warm-up it is short (`warmUpRestS`). No rest follows the last set still
    // to do, or an exercise whose rest is 0.
    async completeSet(setId: string): Promise<Workout> {
      return db.transaction('rw', [...writeTables, db.exercises], async () => {
        const at = now()
        const set = await repos.workoutSets.update(setId, { completedAt: at.toISOString() })
        const workout = await getWorkout(set.workoutId)
        const slots = await liveSlots(workout.id)
        const ids = new Set(slots.map(({ id }) => id))
        const sets = (await db.workoutSets.where('workoutId').equals(workout.id).toArray()).filter(
          (other) => live(other) && ids.has(other.workoutExerciseId),
        )
        // A plan day's later sets of a new exercise take this set's weight.
        const sameSlot = sets.filter((other) => other.workoutExerciseId === set.workoutExerciseId)
        for (const { id } of setsTakingWeight(set, sameSlot)) {
          await repos.workoutSets.update(id, { weightKg: set.weightKg })
        }
        const toDo = sets.some((other) => other.completedAt === null)
        const restSlotId = toDo
          ? restSlotAfter(slots, sets, set.workoutExerciseId, set.position)
          : null
        const restSlot = slots.find(({ id }) => id === restSlotId)
        const fullS = restSlot === undefined ? 0 : await restAfter(restSlot)
        const restS = set.kind === 'warmup' ? warmUpRestS(fullS) : fullS
        if (restS === 0) return clearRest(workout)
        return repos.workouts.update(workout.id, {
          restStartedAt: at.toISOString(),
          restEndsAt: new Date(at.getTime() + restS * 1000).toISOString(),
        })
      })
    },

    // Joins an exercise with the one after it into a superset, or splits the
    // superset between them.
    // A new superset starts with the longest rest of its members, which keep
    // it if they are split again, and a member with fewer sets gets sets added
    // until every member has as many as the one with the most, leading warm-ups
    // aside.
    async linkWithNext(slotId: string, linked: boolean): Promise<void> {
      await db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const slots = await liveSlots(slot.workoutId)
        const changes = linked ? linkWithNext(slots, slotId) : unlinkFromNext(slots, slotId)
        for (const { id, supersetGroup } of changes) {
          await repos.workoutExercises.update(id, { supersetGroup })
        }
        const restOf = await restResolver(db.exercises)
        const rests = sharedValueChanges(await liveSlots(slot.workoutId), restOf, (s) => s.restS)
        for (const { id, value } of rests) {
          await repos.workoutExercises.update(id, { restS: value })
        }
        if (!linked) return
        const workout = await getWorkout(slot.workoutId)
        const members = supersetMembers(await liveSlots(workout.id), slotId)
        const counts = new Map<string, number>()
        for (const member of members) {
          const sets = (await slotSets(member.id)).filter(live)
          counts.set(member.id, sets.length - leadingWarmUps(sets))
        }
        const rounds = Math.max(...counts.values())
        for (const member of members) {
          for (let n = counts.get(member.id) ?? rounds; n < rounds; n += 1) {
            await createSet(member, workout)
          }
        }
      })
    },

    // Sets the rest of a slot's superset, taken after each round, on every
    // member; on the slot alone when it stands alone.
    async setSupersetRest(slotId: string, restS: number): Promise<void> {
      await db.transaction('rw', db.workoutExercises, db.outbox, async () => {
        const slot = await getSlot(slotId)
        for (const { id } of supersetMembers(await liveSlots(slot.workoutId), slotId)) {
          await repos.workoutExercises.update(id, { restS })
        }
      })
    },

    // `setSupersetRest` for a change relative to the stored rest, read in the
    // same transaction so quick taps all count (L-073).
    async stepSupersetRest(slotId: string, change: (restS: number) => number): Promise<void> {
      await db.transaction('rw', db.workoutExercises, db.outbox, db.exercises, async () => {
        const slot = await getSlot(slotId)
        const members = supersetMembers(await liveSlots(slot.workoutId), slotId)
        const restS = change(supersetValue(members, await restResolver(db.exercises)))
        for (const { id } of members) {
          await repos.workoutExercises.update(id, { restS })
        }
      })
    },

    // The exercises to offer in place of a slot's (`swapCandidates`), best first.
    async swapOptions(slotId: string): Promise<SwapOption[]> {
      const slot = await getSlot(slotId)
      const workout = await getWorkout(slot.workoutId)
      const own = await db.exercises.toArray()
      const exercise = [...BUILT_IN_EXERCISES, ...own].find(({ id }) => id === slot.exerciseId)
      if (exercise === undefined) return []
      const library = [...BUILT_IN_EXERCISES, ...own.filter(live)].filter(
        ({ muscle }) => muscle === exercise.muscle,
      )
      const lastTrained = new Map<string, string>()
      await db.workoutSets
        .where('exerciseId')
        .anyOf(library.map(({ id }) => id))
        .filter(live)
        .each(({ exerciseId, completedAt }) => {
          if (completedAt !== null && completedAt > (lastTrained.get(exerciseId) ?? '')) {
            lastTrained.set(exerciseId, completedAt)
          }
        })
      const offered = swapCandidates({
        exercise,
        library,
        inWorkout: new Set((await liveSlots(workout.id)).map(({ exerciseId }) => exerciseId)),
        lastTrained,
      })
      const options: SwapOption[] = []
      for (const candidate of offered) {
        const { previous } = await exerciseHistory(candidate.id, workout)
        const last = previous.find(({ kind }) => kind !== 'warmup') ?? null
        options.push({ exercise: candidate, last })
      }
      return options
    },

    // Puts another exercise in a slot's place for this workout; the plan stays
    // as it is. The new slot takes the number of sets still to do (undone
    // warm-ups aside; one set for cardio), prefilled from the new exercise's own
    // history, and the slot's rep range and rest. Completed sets stay with the
    // old exercise, whose slot is kept for them just before the new one; without
    // any, the old slot is removed and its note moves along.
    //
    // A superset swapped after its first rounds is split at the round where the
    // swapped exercise stands: the rounds up to there stay as they were, and the
    // later rounds of every member move to a new superset with the new exercise,
    // so the exercises still alternate round by round. With only warm-ups done,
    // no round has started: the old exercise leaves the superset with them, and
    // the new one takes its place.
    async swapExercise(slotId: string, exerciseId: string): Promise<ExerciseSwap> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const workout = await getWorkout(slot.workoutId)
        const sets = (await slotSets(slotId)).filter(live)
        const toDo = sets.filter(({ completedAt }) => completedAt === null)
        const done = sets.length - toDo.length
        const slots = await liveSlots(workout.id)
        const members = supersetMembers(slots, slotId)

        // The rounds the swapped exercise has done.
        const rounds = sets
          .slice(leadingWarmUps(sets))
          .filter(({ completedAt }) => completedAt !== null).length
        const inPlace = rounds === 0

        const later: { member: WorkoutExercise; sets: WorkoutSet[] }[] = []
        for (const member of inPlace ? [] : members) {
          const all = (await slotSets(member.id)).filter(live)
          const left = all.slice(leadingWarmUps(all) + rounds)
          if (member.id === slotId || left.length > 0) later.push({ member, sets: left })
        }
        const end = Math.max(...members.map(({ position }) => position))
        for (const { id, position } of slots) {
          if (position > end) {
            await repos.workoutExercises.update(id, { position: position + later.length })
          }
        }
        // Its warm-ups stay on the old exercise's card, before the superset.
        const before = Math.min(...members.map(({ position }) => position))
        if (inPlace && done > 0) {
          for (const { id, position } of slots) {
            if (position >= before) {
              await repos.workoutExercises.update(id, { position: position + 1 })
            }
          }
          await repos.workoutExercises.update(slotId, { position: before, supersetGroup: null })
        }
        const group = Math.max(-1, ...slots.map(({ supersetGroup }) => supersetGroup ?? -1)) + 1
        const placeOf = (memberId: string) =>
          inPlace
            ? {
                position: slot.position + (done > 0 ? 1 : 0),
                supersetGroup: slot.supersetGroup,
              }
            : {
                position: end + 1 + later.findIndex(({ member }) => member.id === memberId),
                supersetGroup: later.length > 1 ? group : null,
              }

        const { logType } = await exerciseFacts(exerciseId)
        const sameLog = logType === (await exerciseFacts(slot.exerciseId)).logType
        const added = await repos.workoutExercises.create({
          workoutId: workout.id,
          exerciseId,
          ...placeOf(slotId),
          note: done === 0 ? slot.note : null,
          repsMin: sameLog ? slot.repsMin : null,
          repsMax: sameLog ? slot.repsMax : null,
          restS: slot.restS,
          planNote: null,
        })
        for (const { id } of toDo) await repos.workoutSets.remove(id)
        if (done === 0) await repos.workoutExercises.remove(slotId)
        const first = await createSet(added, workout)
        const working = withoutWarmUps(toDo).length
        for (let n = 1; n < (logType === 'cardio' ? 1 : working); n += 1) {
          await createSet(added, workout)
        }

        const splitSlots: ExerciseSwap['splitSlots'] = []
        for (const { member, sets: left } of later) {
          if (member.id === slotId) continue
          // Their positions count rounds, without the warm-ups left behind.
          const round = firstRound(await slotSets(member.id)) + rounds
          const shift = (left[0]?.position ?? round) - round
          const to = await repos.workoutExercises.create({ ...member, ...placeOf(member.id) })
          for (const { id, position } of left) {
            await repos.workoutSets.update(id, {
              workoutExerciseId: to.id,
              position: position - shift,
            })
          }
          splitSlots.push({ fromId: member.id, toId: to.id, shift })
        }
        return {
          slot,
          slotRemoved: done === 0,
          leftSuperset: inPlace && done > 0,
          sets: toDo,
          newSlotId: added.id,
          firstSetId: first.id,
          splitSlots,
        }
      })
    },

    // Puts a swap back: the old exercise returns with the sets it had to do, and
    // a split superset is whole again. Does nothing once a set of the new
    // exercise is done, so no logged set is lost.
    async undoSwap(swap: ExerciseSwap): Promise<void> {
      await db.transaction('rw', writeTables, async () => {
        const added = (await slotSets(swap.newSlotId)).filter(live)
        if (added.some(({ completedAt }) => completedAt !== null)) return
        const { position: place } = await getSlot(swap.newSlotId)
        await repos.workoutExercises.remove(swap.newSlotId)
        const { id: workoutExerciseId } = swap.slotRemoved
          ? await repos.workoutExercises.create(swap.slot)
          : swap.slot
        if (swap.leftSuperset) {
          const { supersetGroup } = swap.slot
          await repos.workoutExercises.update(swap.slot.id, { position: place, supersetGroup })
        }
        for (const set of swap.sets) await repos.workoutSets.create({ ...set, workoutExerciseId })
        for (const { fromId, toId, shift } of swap.splitSlots) {
          for (const { id, position } of (await slotSets(toId)).filter(live)) {
            await repos.workoutSets.update(id, {
              workoutExerciseId: fromId,
              position: position + shift,
            })
          }
          await repos.workoutExercises.remove(toId)
        }
      })
    },

    // Moves an exercise one step up (-1) or down (1), keeping supersets
    // together (`moveItem`); the set panel then follows the new order.
    async moveSlot(slotId: string, direction: -1 | 1): Promise<void> {
      await db.transaction('rw', db.workoutExercises, db.outbox, async () => {
        const slot = await getSlot(slotId)
        const slots = await liveSlots(slot.workoutId)
        for (const { id, position } of moveItem(slots, slotId, direction)) {
          await repos.workoutExercises.update(id, { position })
        }
      })
    },

    // Marks a completed set as not done; the rest it started no longer applies.
    async uncompleteSet(setId: string): Promise<Workout> {
      return db.transaction('rw', writeTables, async () => {
        const set = await repos.workoutSets.update(setId, { completedAt: null })
        return clearRest(await getWorkout(set.workoutId))
      })
    },

    // Moves the running rest's end by `deltaS` seconds, never before now.
    async adjustRest(workoutId: string, deltaS: number): Promise<Workout> {
      return db.transaction('rw', db.workouts, db.outbox, async () => {
        const workout = await getWorkout(workoutId)
        if (workout.restEndsAt === null) return workout
        return repos.workouts.update(workoutId, {
          restEndsAt: adjustRestEnd(workout.restEndsAt, deltaS, now().getTime()),
        })
      })
    },

    // Ends the rest: skipped, or its cue dismissed.
    async endRest(workoutId: string): Promise<Workout> {
      return db.transaction('rw', db.workouts, db.outbox, async () =>
        clearRest(await getWorkout(workoutId)),
      )
    },

    async finish(workoutId: string): Promise<Workout> {
      return repos.workouts.update(workoutId, { endedAt: now().toISOString(), ...noRest })
    },
  }
}

export type WorkoutSession = ReturnType<typeof createWorkoutSession>
