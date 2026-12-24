import {
  BUILT_IN_EXERCISES,
  defaultRepRange,
  easeBack,
  type Equipment,
  exerciseBar,
  exerciseLogType,
  inLighterWeek,
  type LocalDate,
  type LogType,
  nextSetValues,
  nextTimedValues,
  type Progression,
  progressedSets,
  progressionFor,
  type RepRange,
  warmUpOffer,
  type WarmUpSlot,
  type WarmUpValues,
  weightStepFor,
  withoutWarmUps,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import { type ExerciseHistory, exerciseHistory, turnToday } from './exercise-history'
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

  const isLighter = async (day: LocalDate) => inLighterWeek(await db.lighterWeeks.toArray(), day)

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
    const back = history.trainedThrough
      ? null
      : easeBack({ ...exercise, performances: history.performances, today })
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

  // A set starts from last time's of the same turn, after the progression: one step heavier
  // at the bottom of the rep range when every working set reached the top in
  // enough workouts in a row, or with more reps for a bodyweight exercise;
  // lighter after a break (`easeBack`);
  // otherwise last time's weight and reps, so the user repeats or beats them.
  // An exercise never done before starts at the low end of its plan's range.
  // A timed or cardio set starts from `nextTimedValues` instead.
  async function createSet(slot: WorkoutExercise, workout: Workout): Promise<WorkoutSet> {
    const all = await slotSets(slot.id)
    const history = await exerciseHistory(
      db,
      slot.exerciseId,
      workout,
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

  return {
    prefillTables,
    isLighter,
    slotProgression,
    exerciseFacts,
    warmUpOffers,
    createSet,
  }
}

export type SessionPrefill = ReturnType<typeof createSessionPrefill>
