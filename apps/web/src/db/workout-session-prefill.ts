import {
  BUILT_IN_EXERCISES,
  type BuiltInExercise,
  type CustomBarWeights,
  type CustomWeightSteps,
  defaultRepRange,
  easeBack,
  type Equipment,
  type Exercise,
  exerciseBar,
  exerciseLogType,
  inLighterWeek,
  type LighterWeek,
  type LocalDate,
  type LogType,
  nextSetValues,
  nextTimedValues,
  type Progression,
  progressedSets,
  type ProgressionChoice,
  progressionFor,
  type RepRange,
  warmUpOffer,
  type WarmUpSlot,
  type WarmUpValues,
  weightStepFor,
  type WeightUnit,
  withoutWarmUps,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import { type ExerciseHistory, readHistories, turnToday } from './exercise-history'
import { createProgressionSettingStore } from './progression-settings'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { createWeightStepStore } from './weight-steps'
import { createBarWeightStore } from './bar-weights'
import { createWeightUnitStore } from './weight-units'
import { firstRound, live, nextPosition, type SessionRows } from './workout-session-rows'

const builtIns = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))

// A slot's rep range from its plan; null for a slot added outside a plan.
function planRange(slot: WorkoutExercise): RepRange | null {
  return slot.repsMin !== null && slot.repsMax !== null
    ? { repsMin: slot.repsMin, repsMax: slot.repsMax }
    : null
}

// Last time's sets from `round` on, at least its last one, to prefill from.
// Warm-ups are no rounds.
function setsFromRound(sets: readonly WorkoutSet[], round: number): readonly WorkoutSet[] {
  const counted = withoutWarmUps(sets)
  return round < counted.length ? counted.slice(round) : counted.slice(-1)
}

// The figures a weight-and-reps set does not have.
export const noTimedValues = {
  durationS: null,
  distanceM: null,
  level: null,
  energyKcal: null,
  avgHeartRateBpm: null,
  inclinePct: null,
  floors: null,
} as const

// What the suggestions for a workout's sets read besides the log.
export interface SessionSettings {
  // The user's own exercises, deleted ones included.
  custom: Map<string, Exercise>
  units: Map<string, WeightUnit>
  steps: CustomWeightSteps
  bars: CustomBarWeights
  progression: ProgressionChoice
  lighterWeeks: LighterWeek[]
}

// An exercise's equipment and log type; one that cannot be found counts as
// other equipment logged with weight and reps.
function factsOf(exercise: BuiltInExercise | Exercise | undefined): {
  equipment: Equipment
  logType: LogType
} {
  return {
    equipment: exercise?.equipment ?? 'other',
    logType: exercise === undefined ? 'weight_reps' : exerciseLogType(exercise),
  }
}

// What a new set starts with, worked out from earlier workouts, the plan and the
// user's settings.
export function createSessionPrefill(db: GainframeDb, repos: Repositories, rows: SessionRows) {
  const { writeTables, allSlots, slotSets, workoutSets } = rows
  const weightUnits = createWeightUnitStore(db, repos)
  const weightSteps = createWeightStepStore(db, repos)
  const barWeights = createBarWeightStore(db, repos)
  const progressionSettings = createProgressionSettingStore(db, repos)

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

  // Read together: in a live query, a read started later may go unobserved (L-026).
  async function readSettings(): Promise<SessionSettings> {
    const [custom, units, steps, bars, progression, lighterWeeks] = await Promise.all([
      db.exercises.toArray(),
      weightUnits.all(),
      weightSteps.all(),
      barWeights.all(),
      progressionSettings.get(),
      db.lighterWeeks.toArray(),
    ])
    return {
      custom: new Map(custom.map((exercise) => [exercise.id, exercise])),
      units,
      steps,
      bars,
      progression,
      lighterWeeks,
    }
  }

  const isLighter = async (day: LocalDate) => inLighterWeek(await db.lighterWeeks.toArray(), day)

  // What a slot's earlier workouts suggest for its sets today, in the
  // exercise's unit and with the user's weight step for its equipment. The
  // user's setting turns off adding weight, not the lighter start after a break.
  // A lighter week keeps the last weight.
  function slotProgression(
    slot: WorkoutExercise,
    history: ExerciseHistory,
    today: LocalDate,
    settings: SessionSettings,
  ): Progression | null {
    if (history.performances.length === 0) return null
    const { equipment, logType } = factsOf(
      builtIns.get(slot.exerciseId) ?? settings.custom.get(slot.exerciseId),
    )
    if (logType !== 'weight_reps') return null
    const unit = settings.units.get(slot.exerciseId) ?? 'kg'
    const exercise = {
      range: planRange(slot),
      bodyweight: equipment === 'bodyweight',
      step: weightStepFor(equipment, unit, settings.steps),
      unit,
    }
    const back = history.trainedThrough
      ? null
      : easeBack({ ...exercise, performances: history.performances, today })
    // The climb back waits during the week; only a first workout after the
    // break still starts lighter.
    if (inLighterWeek(settings.lighterWeeks, today)) return back?.workout === 1 ? back : null
    if (back !== null) return back
    if (!settings.progression.enabled) return null
    return progressionFor({
      ...exercise,
      performances: history.regular.map(({ sets }) => sets),
      topWorkouts: settings.progression.topWorkouts,
    })
  }

  async function exerciseFacts(exerciseId: string) {
    return factsOf(builtIns.get(exerciseId) ?? (await db.exercises.get(exerciseId)))
  }

  // The warm-up sets to offer for each of the workout's slots, given in order.
  function warmUpOffers(
    slots: readonly { slot: WorkoutExercise; sets: readonly WorkoutSet[] }[],
    { custom, units, steps, bars }: SessionSettings,
  ): WarmUpValues[][] {
    const all: WarmUpSlot[] = []
    for (const { slot, sets } of slots) {
      const exercise = builtIns.get(slot.exerciseId) ?? custom.get(slot.exerciseId)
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

  // A set starts from last time's of the same turn, after the progression: one step heavier
  // at the bottom of the rep range when every working set reached the top in
  // enough workouts in a row, or with more reps for a bodyweight exercise;
  // lighter after a break (`easeBack`);
  // otherwise last time's weight and reps, so the user repeats or beats them.
  // An exercise never done before starts at the low end of its plan's range.
  // A timed or cardio set starts from `nextTimedValues` instead.
  // A set added to a finished workout (M1-34) says what was done, not what to
  // aim for: it repeats the last one logged there, else starts from last time
  // without a progression.
  async function createSet(slot: WorkoutExercise, workout: Workout): Promise<WorkoutSet> {
    const all = await slotSets(slot.id)
    const histories = await readHistories(db, workout, [slot.exerciseId])
    const history = histories.of(
      slot.exerciseId,
      turnToday(slot, await allSlots(workout.id), await workoutSets(workout.id)),
    )
    const { logType } = await exerciseFacts(slot.exerciseId)
    const slotFields = {
      workoutExerciseId: slot.id,
      workoutId: slot.workoutId,
      exerciseId: slot.exerciseId,
      position: nextPosition(all),
      rpe: null,
      completedAt: null,
    }
    const logged =
      workout.endedAt === null
        ? undefined
        : withoutWarmUps(all).findLast((set) => live(set) && set.completedAt !== null)
    if (logged !== undefined) {
      const { kind, weightKg, reps, durationS, distanceM, level } = logged
      return repos.workoutSets.create({
        ...slotFields,
        ...noTimedValues,
        ...{ kind, weightKg, reps, durationS, distanceM, level },
      })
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
    const progression =
      workout.endedAt === null
        ? slotProgression(slot, history, workout.localDate, await readSettings())
        : null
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

  return {
    prefillTables,
    readSettings,
    isLighter,
    slotProgression,
    exerciseFacts,
    warmUpOffers,
    createSet,
  }
}

export type SessionPrefill = ReturnType<typeof createSessionPrefill>
