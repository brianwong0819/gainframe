import {
  bodyMeasurementSchema,
  type CorrectedFact,
  factCorrectionSchema,
  type FactNeeds,
  knownFacts,
  type KnownFacts,
  type LearnedFact,
  type LiftPace,
  mealItemSchema,
  mealSchema,
} from '@gainframe/shared'
import { eq } from 'drizzle-orm'
import { z } from 'zod'

import { bodyMeasurements, factCorrections, mealItems, meals } from '../../db/schema.ts'
import { live, readWeights } from '../../jobs/user-data.ts'
import { defineTool, exerciseIndex, type NamedExercise } from '../tools.ts'
import { readPlans } from './plans.ts'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

const weekdayNames = (weekdays: readonly number[]) =>
  weekdays.map((weekday) => WEEKDAYS[weekday - 1] ?? String(weekday))

const clock = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

const round1 = (value: number) => Math.round(value * 10) / 10

type FactView =
  | { status: 'learning'; needs: FactNeeds }
  | { status: 'known'; value: unknown; basis: unknown; suggestion: unknown }
  | { status: 'corrected'; value: unknown; learned: FactView }

// A learned fact for the model: its value and what it rests on, or what it
// still needs. `uses` is left out: it says where the app uses the fact, which
// is the page's concern, not the coach's.
function learned<V, A>(
  fact: LearnedFact<V, A>,
  value: (value: V) => unknown,
  suggestion: (action: A) => unknown = () => null,
): FactView {
  if (fact.status === 'learning') return { status: 'learning', needs: fact.needs }
  return {
    status: 'known',
    value: value(fact.value),
    basis: fact.basis,
    suggestion: fact.action === null ? null : suggestion(fact.action),
  }
}

// A fact the user can correct: their value, when they set one, with what the
// log works out beside it.
function corrected<V, C>(
  fact: CorrectedFact<V, C>,
  value: (value: V) => unknown,
  correction: (correction: C) => unknown,
): FactView {
  return fact.status === 'corrected'
    ? { status: 'corrected', value: correction(fact.value), learned: learned(fact.learned, value) }
    : learned(fact, value)
}

/**
 * The learned facts as the coach reads them: weekdays by name, times as
 * HH:MM in the user's time zone, lifts by name in the app's language.
 */
export function learnedFactsView(facts: KnownFacts, exercises: Map<string, NamedExercise>) {
  const { body, training, food } = facts
  const lift = ({ exerciseId, kgPerMonth, pctPerMonth }: LiftPace) => ({
    exercise: exercises.get(exerciseId)?.name ?? exerciseId,
    kgPerMonth: round1(kgPerMonth),
    pctPerMonth: round1(pctPerMonth),
  })
  return {
    trainingDays: corrected(
      training.days,
      ({ weekdays }) => ({ weekdays: weekdayNames(weekdays) }),
      ({ weekdays }) => ({ weekdays: weekdayNames(weekdays) }),
    ),
    startTime: corrected(
      training.start,
      ({ hour, minute, steady }) => ({ time: clock(hour, minute), steady }),
      ({ hour, minute }) => ({ time: clock(hour, minute) }),
    ),
    rest: learned(
      training.rest,
      ({ plannedS, actualS }) => ({ plannedS, actualS }),
      ({ byS }) => ({ shiftPlannedRestByS: byS }),
    ),
    liftPace: learned(training.pace, ({ fastest, slowest }) => ({
      fastest: lift(fastest),
      slowest: lift(slowest),
    })),
    maintenanceEnergy: corrected(
      body.maintenance,
      ({ kcal, intakeKcal, kgPerWeek }) => ({ kcal, intakeKcal, kgPerWeek: round1(kgPerWeek) }),
      ({ kcal }) => ({ kcal }),
    ),
    // `loss` is not in the description the coach was evaluated with (M4-27); the
    // negative `weightKg` says it.
    weightGain: learned(body.gain, (value) => ({
      ...value,
      verdict: value.verdict === 'loss' ? 'smallGain' : value.verdict,
    })),
    weekendProtein: learned(food.weekendProtein, (value) => value),
    usualBreakfast: learned(food.breakfast, (value) => value),
  }
}

export const getLearnedFacts = defineTool({
  name: 'get_learned_facts',
  description:
    'What the app has worked out about the user\'s habits from their logs, as its "What it knows about you" page shows it: usual training weekdays, usual start time (HH:MM in `timeZone`), real rest between working sets against the planned rest (seconds), the fastest and slowest lift by estimated 1RM trend (kg and percent a month), maintenance energy (kcal), whether the weight gained is likely muscle, weekend against weekday protein (g a day) and the usual breakfast. `weightGain` compares tape measurements between two days (cm) with the weight change (kg): `muscle` (arms or chest grew, waist far less than the `untrainedWaistCm` such a gain adds without training), `waist` (the waist grew about that much), `unclear`, or `smallGain` (too little weight gained to tell); a tape is not a body fat measurement, so present it as likely, never certain. Each fact is "known" with the data it rests on, "learning" with the data it still needs, or "corrected": the user set the value, which wins over what the log works out (under `learned`). Use it for questions about the user\'s routine, schedule, habits, rest, maintenance calories or whether they are gaining muscle or fat.',
  input: z.strictObject({}),
  run: async (context) => {
    const { db, userId } = context
    const [
      { log, custom, profile },
      weights,
      planRows,
      mealRows,
      itemRows,
      measurementRows,
      correctionRows,
    ] = await Promise.all([
      context.user(),
      readWeights(db, userId),
      readPlans(db, userId),
      db.select().from(meals).where(eq(meals.userId, userId)),
      db.select().from(mealItems).where(eq(mealItems.userId, userId)),
      db.select().from(bodyMeasurements).where(eq(bodyMeasurements.userId, userId)),
      db.select().from(factCorrections).where(eq(factCorrections.userId, userId)),
    ])
    // The device's zone, synced with the profile (M5-01); UTC until it is.
    const timeZone = profile?.timeZone ?? 'UTC'
    const facts = knownFacts({
      today: context.today,
      timeZone,
      workouts: log.workouts,
      slots: log.slots,
      sets: log.sets,
      custom,
      plans: planRows.plans,
      planItems: planRows.items,
      weights,
      measurements: z.array(bodyMeasurementSchema).parse(measurementRows),
      meals: live(z.array(mealSchema).parse(mealRows)),
      items: live(z.array(mealItemSchema).parse(itemRows)),
      corrections: z.array(factCorrectionSchema).parse(correctionRows),
    })
    return { timeZone, ...learnedFactsView(facts, exerciseIndex(custom, context.locale)) }
  },
})
