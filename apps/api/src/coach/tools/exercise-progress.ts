import {
  addDays,
  type LocalDate,
  plateauVerdict,
  searchByName,
  strengthHistory,
  type TrainingLog,
} from '@gainframe/shared'
import { z } from 'zod'

import { defineTool, exerciseIndex, type NamedExercise, weightIn } from '../tools.ts'

export const exerciseProgressToolConfig = {
  defaultWeeks: 12,
  maxWeeks: 104,
  // The newest workouts returned as points; the first and best are always given.
  maxPoints: 24,
  // Other trained exercises named when the query matched several.
  maxOtherMatches: 3,
}

const input = z.strictObject({
  exercise: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .describe(
      'The exercise ID from another tool, or its name in Chinese or English (for example "卧推" or "bench press").',
    ),
  weeks: z
    .int()
    .min(1)
    .max(exerciseProgressToolConfig.maxWeeks)
    .default(exerciseProgressToolConfig.defaultWeeks)
    .describe('How many weeks back from today the points cover.'),
})

/**
 * The exercises the user trained that `query` names: an ID first, else the
 * name search the library uses, best match first.
 */
export function findTrained(
  query: string,
  log: Pick<TrainingLog, 'sets'>,
  exercises: ReadonlyMap<string, NamedExercise>,
): NamedExercise[] {
  const trained = [...new Set(log.sets.map(({ exerciseId }) => exerciseId))]
    .map((id) => exercises.get(id))
    .filter((exercise) => exercise !== undefined)
  const byId = trained.find(({ id }) => id === query)
  return byId === undefined ? searchByName(trained, query) : [byId]
}

/**
 * One exercise's strength over time, as its progress chart shows it: per
 * workout its best set by estimated 1RM (by most reps for a bodyweight
 * exercise), in the exercise's unit; the first workout and the best ever; the
 * change across the span; and its plateau when the device's rule finds one.
 */
export function exerciseProgressView(input: {
  exercise: NamedExercise
  log: TrainingLog
  today: LocalDate
  from: LocalDate
}) {
  const { exercise, log, today } = input
  const bodyweight = exercise.equipment === 'bodyweight'
  const unit = log.units.get(exercise.id) ?? 'kg'
  const points = strengthHistory({
    exerciseId: exercise.id,
    workouts: log.workouts,
    sets: log.sets,
    measure: bodyweight ? 'reps' : 'e1rm',
  })
  const point = (at: (typeof points)[number]) => ({
    date: at.localDate,
    value: bodyweight ? at.value : weightIn(at.value, unit),
    weight: weightIn(at.set.weightKg, unit),
    reps: at.set.reps,
  })
  const first = points[0]
  const best = points.reduce<(typeof points)[number] | undefined>(
    (top, at) => (top === undefined || at.value > top.value ? at : top),
    undefined,
  )
  const inSpan = points.filter(({ localDate }) => localDate >= input.from)
  const spanFirst = inSpan[0]
  const spanLast = inSpan.at(-1)
  const verdict = plateauVerdict({ log, exercise, points, today })
  return {
    found: true,
    exercise: { id: exercise.id, name: exercise.name, unit },
    // e1rm: estimated one-rep max in `unit`; reps: most reps in one set.
    measure: bodyweight ? 'reps' : 'e1rm',
    workoutsAllTime: points.length,
    first: first === undefined ? null : point(first),
    best: best === undefined ? null : point(best),
    from: input.from,
    // From the first to the last point of the span, in the measure's unit.
    changeInSpan:
      spanFirst === undefined || spanLast === undefined || inSpan.length < 2
        ? null
        : bodyweight
          ? spanLast.value - spanFirst.value
          : weightIn(spanLast.value - spanFirst.value, unit),
    points: inSpan.slice(-exerciseProgressToolConfig.maxPoints).map(point),
    plateau:
      verdict === null
        ? null
        : {
            weeksFlat: Math.floor(verdict.plateau.days / 7),
            workoutsSinceBest: verdict.plateau.workoutsSince,
          },
  }
}

export const getExerciseProgress = defineTool({
  name: 'get_exercise_progress',
  description:
    "One exercise's strength over time: per workout the best set and its estimated one-rep max (most reps for a bodyweight exercise) in the user's unit for it, the first workout, the best ever, the change over the last `weeks` weeks, and whether it has plateaued. Accepts the exercise's ID or name. Use it for questions about progress on a lift.",
  input,
  run: async (context, { exercise: query, weeks }) => {
    const { log, custom } = await context.user()
    const exercises = exerciseIndex(custom, context.locale)
    const [exercise, ...others] = findTrained(query, log, exercises)
    if (exercise === undefined) {
      return { found: false, query, note: 'No trained exercise has this ID or name.' }
    }
    return {
      ...exerciseProgressView({
        exercise,
        log,
        today: context.today,
        from: addDays(context.today, 1 - weeks * 7),
      }),
      otherMatches: others
        .slice(0, exerciseProgressToolConfig.maxOtherMatches)
        .map(({ id, name }) => ({ id, name })),
    }
  },
})
