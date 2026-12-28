import {
  addDays,
  domainConfig,
  fillFacts,
  type LocalDate,
  type Locale,
  plateauAnalysisSchema,
  type PlateauAdvice,
  plateauSnapshotSchema,
  plateauVerdict,
  strengthHistory,
  type TrainingLog,
  type WeightUnit,
} from '@gainframe/shared'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { z } from 'zod'

import { plateauAnalyses } from '../../db/schema.ts'
import {
  type CoachToolContext,
  defineTool,
  exerciseIndex,
  FLAT_WEEKS,
  lighterWeekSince,
  type NamedExercise,
  weightIn,
} from '../tools.ts'

// The stored analysis of a plateau, filled in the user's language.
interface StoredAnalysis {
  // The user's day when it was written.
  localDate: string
  why: string
  next: string
}

// The rule's suggestion with weights in the exercise's unit.
function adviceView(advice: PlateauAdvice, unit: WeightUnit) {
  if (advice.kind !== 'dropLoad') return advice
  return {
    kind: advice.kind,
    repsMin: advice.repsMin,
    workouts: advice.workouts,
    from: weightIn(advice.fromKg, unit),
    to: weightIn(advice.toKg, unit),
  }
}

/**
 * Every exercise trained in the last `domainConfig.plateau.activeDays` days
 * that the device's rule finds flat (`plateauVerdict`), as its exercise page
 * shows it: the best set and its date, the weeks flat, the workouts since, a
 * lighter week since then, the suggestion, and the stored AI analysis of that
 * plateau where there is one (keyed by exercise and best date, as the plateau
 * job stores it).
 */
export function plateausView(input: {
  log: TrainingLog
  today: LocalDate
  exercises: ReadonlyMap<string, NamedExercise>
  analyses: ReadonlyMap<string, StoredAnalysis>
}) {
  const { log, today } = input
  const recent = new Set(
    log.workouts
      .filter(({ localDate }) => localDate >= addDays(today, -domainConfig.plateau.activeDays))
      .map(({ id }) => id),
  )
  const trained = new Set(
    log.sets.filter(({ workoutId }) => recent.has(workoutId)).map(({ exerciseId }) => exerciseId),
  )
  return [...trained].flatMap((exerciseId) => {
    const exercise = input.exercises.get(exerciseId)
    if (exercise === undefined) return []
    const points = strengthHistory({
      exerciseId,
      workouts: log.workouts,
      sets: log.sets,
      measure: exercise.equipment === 'bodyweight' ? 'reps' : 'e1rm',
    })
    const verdict = plateauVerdict({ log, exercise, points, today })
    if (verdict === null) return []
    const { plateau, unit, bodyweight } = verdict
    const { best } = plateau
    // An analysis from before a break describes an earlier plateau.
    const stored = input.analyses.get(`${exerciseId}/${best.localDate}`)
    const analysis =
      stored === undefined || stored.localDate < plateau.flatSince
        ? null
        : { why: stored.why, next: stored.next }
    return [
      {
        exerciseId,
        name: exercise.name,
        unit,
        measure: bodyweight ? 'reps' : 'e1rm',
        best: {
          date: best.localDate,
          value: bodyweight ? best.value : weightIn(best.value, unit),
          weight: weightIn(best.set.weightKg, unit),
          reps: best.set.reps,
        },
        flatSince: plateau.flatSince,
        weeksFlat: Math.floor(plateau.days / 7),
        workoutsSinceBest: plateau.workoutsSince,
        lighterWeek: lighterWeekSince(log.lighterWeeks, best.localDate),
        advice: adviceView(verdict.advice, unit),
        analysis,
      },
    ]
  })
}

// The user's stored plateau analyses that have text, filled in `locale`.
async function readAnalyses(context: CoachToolContext, locale: Locale) {
  const rows = await context.db
    .select()
    .from(plateauAnalyses)
    .where(
      and(
        eq(plateauAnalyses.userId, context.userId),
        isNull(plateauAnalyses.deletedAt),
        isNotNull(plateauAnalyses.analysis),
      ),
    )
  const analyses = new Map<string, StoredAnalysis>()
  for (const row of rows) {
    const { facts } = plateauSnapshotSchema.parse(row.snapshot)
    const text = plateauAnalysisSchema.parse(row.analysis)[locale]
    const why = fillFacts(text.why, facts, locale)
    const next = fillFacts(text.next, facts, locale)
    if (why !== null && next !== null)
      analyses.set(`${row.exerciseId}/${row.bestDate}`, { localDate: row.localDate, why, next })
  }
  return analyses
}

export const getPlateaus = defineTool({
  name: 'get_plateaus',
  description: `The user's lifts that have stopped progressing, by the app's plateau rule: for each, its ID, name, best set and date (estimated one-rep max, or most reps for a bodyweight exercise), workouts since the best, \`weeksFlat\` counted from \`flatSince\`, the rule's suggestion (moreSets, lighterWeek, dropLoad or harder) and the stored AI analysis when one was written. \`flatSince\` is the day of the best set, or later when a training break or a lighter week came after it, because the count starts again after those; a lift's \`lighterWeek\` is the one since its best, or null. The \`lighterWeek\` beside the list is one in progress, about to start or ended less than ${FLAT_WEEKS} weeks ago: until ${FLAT_WEEKS} weeks after it no lift is judged, so an empty list then means it is too early to tell, not that every lift is rising; say so and name the lighter week. An empty list without one means no lift is stuck. Use it for questions about stalls or what to change.`,
  input: z.strictObject({}),
  run: async (context) => {
    const [{ log, custom }, analyses] = await Promise.all([
      context.user(),
      readAnalyses(context, context.locale),
    ])
    return {
      // A lighter week that still keeps the rule quiet.
      lighterWeek: lighterWeekSince(
        log.lighterWeeks,
        addDays(context.today, -domainConfig.plateau.flatDays),
      ),
      plateaus: plateausView({
        log,
        today: context.today,
        exercises: exerciseIndex(custom, context.locale),
        analyses,
      }),
    }
  },
})
