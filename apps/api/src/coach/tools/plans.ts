import {
  activePlanOf,
  nextPlanDay,
  type Plan,
  type PlanDay,
  type PlanItem,
  planDaySchema,
  planItemSchema,
  planSchema,
  supersetLabels,
  type Workout,
  type WorkoutExercise,
  type WorkoutSet,
  workoutSetSchema,
} from '@gainframe/shared'
import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '../../db/client.ts'
import { planDays, planItems, plans, workoutSets } from '../../db/schema.ts'
import { live } from '../../jobs/user-data.ts'
import { defineTool, exerciseIndex, type NamedExercise } from '../tools.ts'

// The user's live plans, days and items.
export async function readPlans(db: Database, userId: string) {
  const [planRows, dayRows, itemRows] = await Promise.all([
    db.select().from(plans).where(eq(plans.userId, userId)),
    db.select().from(planDays).where(eq(planDays.userId, userId)),
    db.select().from(planItems).where(eq(planItems.userId, userId)),
  ])
  return {
    plans: live(z.array(planSchema).parse(planRows)),
    days: live(z.array(planDaySchema).parse(dayRows)),
    items: live(z.array(planItemSchema).parse(itemRows)),
  }
}

// The user's live sets that were planned but not done, which the training log
// leaves out. The next day depends on them (`cutShort`).
async function readSetsNotDone(db: Database, userId: string): Promise<WorkoutSet[]> {
  const rows = await db
    .select()
    .from(workoutSets)
    .where(
      and(
        eq(workoutSets.userId, userId),
        isNull(workoutSets.completedAt),
        isNull(workoutSets.deletedAt),
      ),
    )
  return z.array(workoutSetSchema).parse(rows)
}

/**
 * The current plan as the plan editor shows it: its days in rotation order
 * and the day due next (`nextPlanDay`), each day's exercises in order with
 * sets, rep range, rest (the exercise's default when the item sets none),
 * superset label and note; and the names of the other plans.
 */
export function plansView(input: {
  plans: readonly Plan[]
  days: readonly PlanDay[]
  items: readonly PlanItem[]
  workouts: readonly Workout[]
  slots: readonly WorkoutExercise[]
  sets: readonly WorkoutSet[]
  exercises: ReadonlyMap<string, NamedExercise>
}) {
  const current = activePlanOf(input.plans)
  const others = input.plans
    .filter((plan) => plan.id !== current?.id)
    .map(({ name }) => name)
    .toSorted()
  if (current === undefined) return { current: null, otherPlans: others }
  const days = input.days
    .filter((day) => day.planId === current.id)
    .toSorted((a, b) => a.position - b.position)
  return {
    current: {
      name: current.name,
      nextDay: nextPlanDay(days, input.workouts, input.slots, input.sets)?.name ?? null,
      days: days.map((day) => {
        const items = input.items
          .filter((item) => item.planDayId === day.id)
          .toSorted((a, b) => a.position - b.position)
        const labels = supersetLabels(items)
        return {
          name: day.name,
          exercises: items.map((item) => {
            const exercise = input.exercises.get(item.exerciseId)
            const logType = exercise?.logType ?? 'weight_reps'
            return {
              exerciseId: item.exerciseId,
              name: exercise?.name ?? null,
              logType,
              sets: item.targetSets,
              // As in the plan editor: a hold or cardio has no reps (the
              // stored range is never shown), and cardio starts no rest.
              ...(logType === 'weight_reps' && { repsMin: item.repsMin, repsMax: item.repsMax }),
              ...(logType !== 'cardio' && {
                restS: item.restS ?? exercise?.defaultRestS ?? null,
              }),
              superset: labels.get(item.id) ?? null,
              note: item.note,
            }
          }),
        }
      }),
    },
    otherPlans: others,
  }
}

export const getPlans = defineTool({
  name: 'get_plans',
  description:
    "The user's current training plan: its days in rotation order and the day due next, and for each day its exercises in order with ID, name, log type (weight_reps, duration for a timed hold, or cardio), sets, rep range (weight_reps only), rest in seconds (not for cardio), superset label (A1, A2 alternate; rest comes after each round) and the user's note; plus the names of other saved plans. Use it to explain or adjust the plan, its volume or its rest times.",
  input: z.strictObject({}),
  run: async (context) => {
    const [{ log, custom }, rows, notDone] = await Promise.all([
      context.user(),
      readPlans(context.db, context.userId),
      readSetsNotDone(context.db, context.userId),
    ])
    return plansView({
      ...rows,
      workouts: log.workouts,
      slots: log.slots,
      sets: [...log.sets, ...notDone],
      exercises: exerciseIndex(custom, context.locale),
    })
  },
})
