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
  type WorkoutSet,
} from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '../../db/client.ts'
import { planDays, planItems, plans } from '../../db/schema.ts'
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
      nextDay: nextPlanDay(days, input.workouts, input.sets)?.name ?? null,
      days: days.map((day) => {
        const items = input.items
          .filter((item) => item.planDayId === day.id)
          .toSorted((a, b) => a.position - b.position)
        const labels = supersetLabels(items)
        return {
          name: day.name,
          exercises: items.map((item) => {
            const exercise = input.exercises.get(item.exerciseId)
            return {
              exerciseId: item.exerciseId,
              name: exercise?.name ?? null,
              sets: item.targetSets,
              repsMin: item.repsMin,
              repsMax: item.repsMax,
              restS: item.restS ?? exercise?.defaultRestS ?? null,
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
    "The user's current training plan: its days in rotation order and the day due next, and for each day its exercises in order with ID, name, sets, rep range, rest in seconds, superset label (A1, A2 alternate; rest comes after each round) and the user's note; plus the names of other saved plans. Use it to explain or adjust the plan, its volume or its rest times.",
  input: z.strictObject({}),
  run: async (context) => {
    const [{ log, custom }, rows] = await Promise.all([
      context.user(),
      readPlans(context.db, context.userId),
    ])
    return plansView({
      ...rows,
      workouts: log.workouts,
      sets: log.sets,
      exercises: exerciseIndex(custom, context.locale),
    })
  },
})
