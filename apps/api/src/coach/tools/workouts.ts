import {
  addDays,
  loadRules,
  type LocalDate,
  summarizeHistory,
  type WeightUnit,
  type WorkoutSummaryEntry,
} from '@gainframe/shared'
import { z } from 'zod'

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
 * The finished workouts of `from` onwards, newest first: each one's day, the
 * plan day it followed, length, sets and records, and per exercise its
 * working sets and top set. `entries` are newest first (`summarizeHistory`).
 */
export function workoutsView(input: {
  entries: readonly WorkoutSummaryEntry[]
  from: LocalDate
  exercises: ReadonlyMap<string, NamedExercise>
  units: ReadonlyMap<string, WeightUnit>
  dayNames: ReadonlyMap<string, string>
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
        .map(({ slot, sets, topSet, records }) => {
          const unit = input.units.get(slot.exerciseId) ?? 'kg'
          return {
            exerciseId: slot.exerciseId,
            name: input.exercises.get(slot.exerciseId)?.name ?? null,
            unit,
            workingSets: sets.filter(({ kind }) => kind !== 'warmup').length,
            topSet:
              topSet === null
                ? null
                : { weight: weightIn(topSet.weightKg, unit), reps: topSet.reps },
            records: records.length,
          }
        }),
    })),
  }
}

export const getWorkouts = defineTool({
  name: 'get_workouts',
  description:
    "The user's finished workouts of the last `days` days, newest first: date, plan day, length in minutes, sets done and new records, and for each exercise its ID, name, working sets and top set (weight in the exercise's unit, reps). Use it for questions about recent training, consistency or what was done on a day, and to find an exercise's ID.",
  input,
  run: async (context, { days }) => {
    const { log, custom } = await context.user()
    const plans = await readPlans(context.db, context.userId)
    return workoutsView({
      entries: summarizeHistory({ ...log, load: loadRules(custom) }),
      from: addDays(context.today, 1 - days),
      exercises: exerciseIndex(custom, context.locale),
      units: log.units,
      dayNames: new Map(plans.days.map((day) => [day.id, day.name])),
    })
  },
})
