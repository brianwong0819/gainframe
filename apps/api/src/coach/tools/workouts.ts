import {
  addDays,
  bodyWeightOn,
  cardioEnergy,
  distanceUnitFor,
  formatClock,
  fromMeters,
  loadRules,
  type LocalDate,
  summarizeHistory,
  type WeightUnit,
  type WorkoutSet,
  type WorkoutSummaryEntry,
} from '@gainframe/shared'
import { z } from 'zod'

import { readWeights } from '../../jobs/user-data.ts'
import { defineTool, exerciseIndex, type NamedExercise, weightIn } from '../tools.ts'
import { readPlans } from './plans.ts'

export const workoutsToolConfig = {
  defaultDays: 14,
  maxDays: 90,
  // The newest workouts returned; older ones in the span are only counted.
  maxWorkouts: 20,
}

const input = z.strictObject({
  days: z
    .int()
    .min(1)
    .max(workoutsToolConfig.maxDays)
    .default(workoutsToolConfig.defaultDays)
    .describe('How many days back from today to look, today included.'),
})

/**
 * One set as the app reads it. A timed set (M1-14) has its time and no reps,
 * with its added load only when there is one; a cardio set also what the
 * machine showed, its distance following the exercise's unit, and its energy
 * as the summary screen gives it (`cardioEnergy`).
 */
export function setView(set: WorkoutSet, unit: WeightUnit, bodyWeightKg: number | null) {
  if (set.durationS === null) return { weight: weightIn(set.weightKg, unit), reps: set.reps }
  const distanceUnit = distanceUnitFor(unit)
  const energy = cardioEnergy([set], bodyWeightKg)
  return {
    time: formatClock(set.durationS),
    ...(set.weightKg > 0 && { weight: weightIn(set.weightKg, unit) }),
    ...(set.distanceM !== null && {
      distance: fromMeters(set.distanceM, distanceUnit),
      distanceUnit,
    }),
    ...(set.level !== null && { level: set.level }),
    ...(energy !== null && { energyKcal: energy.kcal, energyEstimated: energy.estimated }),
  }
}

/**
 * The finished workouts of `from` onwards, newest first: each one's day, the
 * plan day it followed, length, sets and records, and per exercise its log
 * type, working sets and top set, or each of those sets for cardio, which has
 * no one best. `entries` are newest first (`summarizeHistory`).
 */
export function workoutsView(input: {
  entries: readonly WorkoutSummaryEntry[]
  from: LocalDate
  exercises: ReadonlyMap<string, NamedExercise>
  units: ReadonlyMap<string, WeightUnit>
  dayNames: ReadonlyMap<string, string>
  // One weight a day, for the energy of cardio sets without a machine figure.
  weights: Parameters<typeof bodyWeightOn>[0]
}) {
  const inSpan = input.entries.filter(({ workout }) => workout.localDate >= input.from)
  const shown = inSpan.slice(0, workoutsToolConfig.maxWorkouts)
  return {
    from: input.from,
    workoutCount: inSpan.length,
    // Workouts in the span left out after the newest `maxWorkouts`.
    omitted: inSpan.length - shown.length,
    workouts: shown.map(({ workout, summary }) => ({
      date: workout.localDate,
      planDay: workout.planDayId === null ? null : (input.dayNames.get(workout.planDayId) ?? null),
      durationMin: summary.durationS === null ? null : Math.round(summary.durationS / 60),
      setsDone: summary.setsDone,
      records: summary.recordCount,
      exercises: summary.exercises
        .filter(({ setsDone }) => setsDone > 0)
        .map(({ slot, sets, topSet, record }) => {
          const unit = input.units.get(slot.exerciseId) ?? 'kg'
          const exercise = input.exercises.get(slot.exerciseId)
          const logType = exercise?.logType ?? 'weight_reps'
          const working = sets.filter(({ kind }) => kind !== 'warmup')
          const bodyWeightKg = bodyWeightOn(input.weights, workout.localDate)
          const view = (set: WorkoutSet) => setView(set, unit, bodyWeightKg)
          return {
            exerciseId: slot.exerciseId,
            name: exercise?.name ?? null,
            logType,
            ...(logType !== 'cardio' && { unit }),
            // As in the app: a bodyweight exercise or a hold logs only what was added.
            ...((exercise?.equipment === 'bodyweight' || logType === 'duration') &&
              logType !== 'cardio' && { weightIsAddedToBodyWeight: true }),
            workingSets: working.length,
            ...(logType === 'cardio'
              ? { sets: working.map(view) }
              : { topSet: topSet === null ? null : view(topSet) }),
            record: record !== null,
          }
        }),
    })),
  }
}

export const getWorkouts = defineTool({
  name: 'get_workouts',
  description:
    "The user's finished workouts of the last `days` days, newest first: date, plan day, length in minutes, sets done and new records, and for each exercise its ID, name, log type and working sets. The top set of a weight_reps exercise is weight (in the exercise's unit) and reps; of a duration (timed hold) exercise its time and any added weight; a cardio exercise lists every set with its time and, when known, distance, level and energy (energyEstimated: worked out from body weight, not read off the machine). weightIsAddedToBodyWeight marks a load added to body weight. Use it for questions about recent training, consistency or what was done on a day, and to find an exercise's ID.",
  input,
  run: async (context, { days }) => {
    const { log, custom } = await context.user()
    const [plans, weights] = await Promise.all([
      readPlans(context.db, context.userId),
      readWeights(context.db, context.userId),
    ])
    return workoutsView({
      entries: summarizeHistory({ ...log, load: loadRules(custom) }),
      from: addDays(context.today, 1 - days),
      exercises: exerciseIndex(custom, context.locale),
      units: log.units,
      dayNames: new Map(plans.days.map((day) => [day.id, day.name])),
      weights,
    })
  },
})
