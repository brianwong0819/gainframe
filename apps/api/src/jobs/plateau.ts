import {
  addDays,
  BUILT_IN_EXERCISES,
  bodyMetricSchema,
  dailyProteinG,
  dailyWeights,
  domainConfig,
  exerciseMuscles,
  exerciseSchema,
  exerciseUnitSchema,
  type LocalDate,
  latestWeightSteps,
  type PlateauAnalysis,
  plateauAnalysisReplySchema,
  type PlateauSnapshot,
  plateauSnapshot,
  plateauVerdict,
  profileSchema,
  strengthHistory,
  toLocalDate,
  type TrainingLog,
  uuidv7,
  type WeightUnit,
  weightStepSchema,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '@gainframe/shared'
import { randomBytes } from 'node:crypto'
import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import { z } from 'zod'

import * as plateauV1 from '../../prompts/plateau/v1.ts'
import { aiConfig } from '../ai/config.ts'
import type { AiResult, createAi } from '../ai/generate.ts'
import type { Database } from '../db/client.ts'
import {
  bodyMetrics,
  deletedUsers,
  exercises,
  exerciseUnits,
  mealItems,
  meals,
  plateauAnalyses,
  profiles,
  syncState,
  weightSteps,
  workoutExercises,
  workouts,
  workoutSets,
} from '../db/schema.ts'
import { errorFields, type Logger } from '../log.ts'
import { messages } from '../notifications/messages.ts'
import { notifyUser } from '../notifications/subscriptions.ts'
import type { PushOptions, SendNotification } from '../notifications/web-push.ts'

// The plateau job (M5-05): after a sync push that applied a finished workout
// for a member of the `ai` group, the API starts it in the jobs function for
// that user (routes/sync.ts). It judges every exercise trained lately with
// the device's rule (`plateauVerdict`), and for a plateau not analysed yet it
// stores the snapshot, asks the model to explain it, and pushes.
export const plateauJobConfig = {
  // Worth reading for days; a later workout may end the plateau.
  push: { ttlS: 3 * 24 * 3600, urgency: 'normal' } satisfies PushOptions,
  path: (exerciseId: string) => `/progress/exercise#${exerciseId}`,
}

export const plateauJobSchema = z.strictObject({
  job: z.literal('plateau'),
  userId: z.string().min(1),
})
export type PlateauJob = z.infer<typeof plateauJobSchema>

export const isPlateauJob = (event: unknown): event is PlateauJob =>
  plateauJobSchema.safeParse(event).success

/** Starts the plateau job without waiting for it (lambda.ts, dev.ts). */
export type StartPlateauJob = (job: PlateauJob) => Promise<void>

export interface PlateauJobDeps {
  db: Database
  generate: ReturnType<typeof createAi>
  // Null without a VAPID key: the analysis is stored but not announced.
  send: SendNotification | null
  log: Logger
  now: Date
}

export interface PlateauRun {
  plateaus: number
  analysed: number
  failed: number
}

const PROMPTS = { 1: plateauV1 } as const

function prompt(version: number) {
  if (version !== 1) throw new Error(`No plateau prompt version ${String(version)}`)
  return PROMPTS[version]
}

/**
 * The model's explanation of a plateau: why the lift stalled and the next
 * step, in both languages, with every number a reference to a fact of
 * `snapshot` that code fills in ("Prompts" in docs/ai.md). `userId` comes
 * from the verified token that started the job, never from the model.
 */
export function analyzePlateau(
  generate: ReturnType<typeof createAi>,
  input: { userId: string; log: Logger; snapshot: PlateauSnapshot; exerciseName: string },
): Promise<AiResult<PlateauAnalysis>> {
  const { system, request } = prompt(aiConfig.features.plateau.promptVersion)
  return generate({
    feature: 'plateau',
    userId: input.userId,
    log: input.log,
    system: system(),
    content: [{ type: 'text', text: request(input.snapshot, input.exerciseName) }],
    schema: plateauAnalysisReplySchema(input.snapshot.facts),
  })
}

const live = <T extends { deletedAt: string | null }>(rows: T[]) =>
  rows.filter((row) => row.deletedAt === null)

// The user's training log as the device holds it, parsed with the shared
// schemas, and the latest profile.
async function readUser(db: Database, userId: string) {
  const [workoutRows, setRows, slotRows, customRows, unitRows, stepRows, profileRows] =
    await Promise.all([
      db.select().from(workouts).where(eq(workouts.userId, userId)),
      db
        .select()
        .from(workoutSets)
        .where(and(eq(workoutSets.userId, userId), isNotNull(workoutSets.completedAt))),
      db.select().from(workoutExercises).where(eq(workoutExercises.userId, userId)),
      db.select().from(exercises).where(eq(exercises.userId, userId)),
      db.select().from(exerciseUnits).where(eq(exerciseUnits.userId, userId)),
      db.select().from(weightSteps).where(eq(weightSteps.userId, userId)),
      db
        .select()
        .from(profiles)
        .where(and(eq(profiles.userId, userId), isNull(profiles.deletedAt)))
        .orderBy(desc(profiles.updatedAt))
        .limit(1),
    ])
  const custom = z.array(exerciseSchema).parse(customRows)
  const units = new Map<string, WeightUnit>()
  const latestUnit = new Map<string, { updatedAt: string; weightUnit: WeightUnit }>()
  for (const row of live(z.array(exerciseUnitSchema).parse(unitRows))) {
    const kept = latestUnit.get(row.exerciseId)
    if (kept === undefined || row.updatedAt > kept.updatedAt) latestUnit.set(row.exerciseId, row)
  }
  for (const [exerciseId, { weightUnit }] of latestUnit) {
    if (weightUnit !== 'kg') units.set(exerciseId, weightUnit)
  }
  const log: TrainingLog = {
    workouts: live(z.array(workoutSchema).parse(workoutRows)),
    sets: live(z.array(workoutSetSchema).parse(setRows)),
    slots: live(z.array(workoutExerciseSchema).parse(slotRows)),
    muscles: exerciseMuscles(custom),
    units,
    steps: latestWeightSteps(z.array(weightStepSchema).parse(stepRows)),
  }
  const profile = profileRows[0] === undefined ? null : profileSchema.parse(profileRows[0])
  return { log, custom, profile }
}

// The day each food day of `from` to `to` holds: its protein, energy and meals.
async function readFoodDays(db: Database, userId: string, from: LocalDate, to: LocalDate) {
  const rows = await db
    .select({
      localDate: meals.localDate,
      mealId: meals.id,
      proteinG: sql<string>`coalesce(sum(${mealItems.proteinG}), 0)`,
      kcal: sql<string>`coalesce(sum(${mealItems.kcal}), 0)`,
    })
    .from(meals)
    .leftJoin(
      mealItems,
      and(
        eq(mealItems.mealId, meals.id),
        eq(mealItems.userId, userId),
        isNull(mealItems.deletedAt),
      ),
    )
    .where(
      and(
        eq(meals.userId, userId),
        isNull(meals.deletedAt),
        gte(meals.localDate, from),
        lte(meals.localDate, to),
      ),
    )
    .groupBy(meals.localDate, meals.id)
  const days = new Map<string, { proteinG: number; kcal: number; meals: number }>()
  for (const row of rows) {
    const day = days.get(row.localDate) ?? { proteinG: 0, kcal: 0, meals: 0 }
    days.set(row.localDate, {
      proteinG: day.proteinG + Number(row.proteinG),
      kcal: day.kcal + Number(row.kcal),
      meals: day.meals + 1,
    })
  }
  const result = []
  for (let day = from; day <= to; day = addDays(day, 1)) {
    result.push(days.get(day) ?? { proteinG: 0, kcal: 0, meals: 0 })
  }
  return result
}

const nextId = (now: Date) => uuidv7(now.getTime(), randomBytes(10))

// Writes the row under the user's sync state lock with the next
// `server_version`, as a push does, so a pull pages it in order and an
// account deleted meanwhile does not get it back. False when the plateau
// already has a row, or the account is gone.
class AccountGone extends Error {}

async function claim(
  db: Database,
  row: Omit<typeof plateauAnalyses.$inferInsert, 'serverVersion'>,
): Promise<boolean> {
  const insert = db.transaction(async (tx) => {
    const [state] = await tx
      .insert(syncState)
      .values({ userId: row.userId, serverVersion: 1 })
      .onConflictDoUpdate({
        target: syncState.userId,
        set: { serverVersion: sql`${syncState.serverVersion} + 1` },
      })
      .returning({ serverVersion: syncState.serverVersion })
    if (state === undefined) throw new Error('sync state upsert returned no row')
    const [deleted] = await tx
      .select({ userId: deletedUsers.userId })
      .from(deletedUsers)
      .where(eq(deletedUsers.userId, row.userId))
    // Thrown to roll back the sync state the upsert just created.
    if (deleted !== undefined) throw new AccountGone()
    const inserted = await tx
      .insert(plateauAnalyses)
      .values({ ...row, serverVersion: state.serverVersion })
      .onConflictDoNothing()
      .returning({ id: plateauAnalyses.id })
    return inserted.length > 0
  })
  return insert.catch((error: unknown) => {
    if (error instanceof AccountGone) return false
    throw error
  })
}

async function store(
  db: Database,
  userId: string,
  id: string,
  fields: Pick<typeof plateauAnalyses.$inferInsert, 'analysis' | 'model' | 'promptVersion'>,
  now: Date,
) {
  await db.transaction(async (tx) => {
    const [state] = await tx
      .update(syncState)
      .set({ serverVersion: sql`${syncState.serverVersion} + 1` })
      .where(eq(syncState.userId, userId))
      .returning({ serverVersion: syncState.serverVersion })
    if (state === undefined) return
    await tx
      .update(plateauAnalyses)
      .set({ ...fields, updatedAt: now.toISOString(), serverVersion: state.serverVersion })
      .where(and(eq(plateauAnalyses.userId, userId), eq(plateauAnalyses.id, id)))
  })
}

/** Analyses each new plateau of the user (M5-05). */
export async function runPlateauJob(deps: PlateauJobDeps, job: PlateauJob): Promise<PlateauRun> {
  const { db, log, now } = deps
  const { userId } = job
  const run: PlateauRun = { plateaus: 0, analysed: 0, failed: 0 }
  const { log: training, custom, profile } = await readUser(db, userId)
  const latest = training.workouts.toSorted((a, b) => b.localDate.localeCompare(a.localDate))[0]
  if (latest === undefined) return run
  // The day in the user's zone; without a profile, the latest workout's day,
  // which the push that started the job has just finished.
  const timeZone = profile?.timeZone ?? null
  const today = timeZone === null ? latest.localDate : toLocalDate(now.toISOString(), timeZone)
  const recent = new Set(
    training.workouts
      .filter(({ localDate }) => localDate >= addDays(today, -domainConfig.plateau.activeDays))
      .map(({ id }) => id),
  )
  const exerciseIds = new Set(
    training.sets.filter(({ workoutId }) => recent.has(workoutId)).map((set) => set.exerciseId),
  )
  const done = new Set(
    (
      await db
        .select({ exerciseId: plateauAnalyses.exerciseId, bestDate: plateauAnalyses.bestDate })
        .from(plateauAnalyses)
        .where(eq(plateauAnalyses.userId, userId))
    ).map(({ exerciseId, bestDate }) => `${exerciseId}/${bestDate}`),
  )
  const weighIns = live(
    z
      .array(bodyMetricSchema)
      .parse(await db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, userId))),
  )
  const weights = dailyWeights(weighIns)

  for (const exerciseId of exerciseIds) {
    const exercise =
      BUILT_IN_EXERCISES.find(({ id }) => id === exerciseId) ??
      custom.find(({ id }) => id === exerciseId)
    if (exercise === undefined) continue
    const points = strengthHistory({
      exerciseId,
      workouts: [...training.workouts],
      sets: [...training.sets],
      measure: exercise.equipment === 'bodyweight' ? 'reps' : 'e1rm',
    })
    const verdict = plateauVerdict({ log: training, exercise, points, today })
    if (verdict === null) continue
    run.plateaus += 1
    const bestDate = verdict.plateau.best.localDate
    if (done.has(`${exerciseId}/${bestDate}`)) continue
    try {
      const proteinG = profile === null ? null : dailyProteinG(profile, weights.at(-1)?.weightKg)
      const snapshot = plateauSnapshot({
        exercise,
        verdict,
        weights,
        foodDays: await readFoodDays(db, userId, addDays(bestDate, 1), today),
        targets:
          profile === null || proteinG === null ? null : { proteinG, kcal: profile.kcalTarget },
        phase: profile?.phase ?? null,
      })
      const id = nextId(now)
      const stamp = now.toISOString()
      const claimed = await claim(db, {
        id,
        userId,
        createdAt: stamp,
        updatedAt: stamp,
        deletedAt: null,
        exerciseId,
        bestDate,
        localDate: today,
        snapshot,
        analysis: null,
        model: null,
        promptVersion: null,
      })
      if (!claimed) continue
      const names = {
        zh: exercise.nameZh ?? exercise.nameEn ?? '',
        en: exercise.nameEn ?? exercise.nameZh ?? '',
      }
      const result = await analyzePlateau(deps.generate, {
        userId,
        log,
        snapshot,
        exerciseName: names.en,
      })
      if (!result.ok) {
        run.failed += 1
        // Over the daily cap: a later workout tries again.
        if (result.outcome === 'capped') {
          await db
            .delete(plateauAnalyses)
            .where(and(eq(plateauAnalyses.userId, userId), eq(plateauAnalyses.id, id)))
        }
        continue
      }
      await store(
        db,
        userId,
        id,
        { analysis: result.value, model: result.model, promptVersion: result.promptVersion },
        now,
      )
      run.analysed += 1
      if (deps.send === null) continue
      const weeks = Math.floor(verdict.plateau.days / 7)
      const sent = await notifyUser(
        db,
        deps.send,
        log,
        userId,
        (locale) => ({
          title: messages[locale].plateauTitle({ exercise: names[locale], weeks }),
          body: messages[locale].plateauBody,
          path: plateauJobConfig.path(exerciseId),
        }),
        plateauJobConfig.push,
      )
      log.info('plateau sent', { userId, ...sent })
    } catch (error) {
      run.failed += 1
      log.error('plateau analysis failed', { userId, ...errorFields(error) })
    }
  }
  log.info('plateau job finished', { userId, ...run })
  return run
}
