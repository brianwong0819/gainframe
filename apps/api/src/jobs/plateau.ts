import {
  addDays,
  BUILT_IN_EXERCISES,
  dailyProteinG,
  domainConfig,
  type PlateauAnalysis,
  plateauAnalysisReplySchema,
  type PlateauSnapshot,
  plateauSnapshot,
  plateauVerdict,
  type LocalDate,
  strengthHistory,
  toLocalDate,
} from '@gainframe/shared'
import { and, eq, lt } from 'drizzle-orm'
import { z } from 'zod'

import * as plateauV1 from '../../prompts/plateau/v1.ts'
import { aiConfig } from '../ai/config.ts'
import type { AiResult, createAi } from '../ai/generate.ts'
import type { Database } from '../db/client.ts'
import { plateauAnalyses } from '../db/schema.ts'
import { errorFields, type Logger } from '../log.ts'
import { messages } from '../notifications/messages.ts'
import { notifyUser } from '../notifications/subscriptions.ts'
import type { PushOptions, SendNotification } from '../notifications/web-push.ts'
import { AccountGone, claimServerVersion, nextServerVersion, serverRowId } from './server-rows.ts'
import { readFoodDays, readUser, readWeights } from './user-data.ts'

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

// Writes the row (server-rows.ts), or takes over the one of an earlier plateau
// at the same best, from before `flatSince` (a break or a lighter week came
// between). The row's ID; null when this plateau already has its row, or the
// account is gone.
async function claim(
  db: Database,
  row: Omit<typeof plateauAnalyses.$inferInsert, 'serverVersion'>,
  flatSince: LocalDate,
): Promise<string | null> {
  const insert = db.transaction(async (tx) => {
    const serverVersion = await claimServerVersion(tx, row.userId)
    const inserted = await tx
      .insert(plateauAnalyses)
      .values({ ...row, serverVersion })
      .onConflictDoUpdate({
        target: [plateauAnalyses.userId, plateauAnalyses.exerciseId, plateauAnalyses.bestDate],
        set: {
          updatedAt: row.updatedAt,
          deletedAt: null,
          localDate: row.localDate,
          snapshot: row.snapshot,
          analysis: null,
          model: null,
          promptVersion: null,
          serverVersion,
        },
        setWhere: lt(plateauAnalyses.localDate, flatSince),
      })
      .returning({ id: plateauAnalyses.id })
    return inserted[0]?.id ?? null
  })
  return insert.catch((error: unknown) => {
    if (error instanceof AccountGone) return null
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
    const serverVersion = await nextServerVersion(tx, userId)
    if (serverVersion === null) return
    await tx
      .update(plateauAnalyses)
      .set({ ...fields, updatedAt: now.toISOString(), serverVersion })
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
  // The day each plateau was analysed.
  const done = new Map(
    (
      await db
        .select({
          exerciseId: plateauAnalyses.exerciseId,
          bestDate: plateauAnalyses.bestDate,
          localDate: plateauAnalyses.localDate,
        })
        .from(plateauAnalyses)
        .where(eq(plateauAnalyses.userId, userId))
    ).map(({ exerciseId, bestDate, localDate }) => [`${exerciseId}/${bestDate}`, localDate]),
  )
  const weights = await readWeights(db, userId)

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
    const { best, flatSince } = verdict.plateau
    const bestDate = best.localDate
    const analysedOn = done.get(`${exerciseId}/${bestDate}`)
    if (analysedOn !== undefined && analysedOn >= flatSince) continue
    try {
      const proteinG = profile === null ? null : dailyProteinG(profile, weights.at(-1)?.weightKg)
      const snapshot = plateauSnapshot({
        exercise,
        verdict,
        weights,
        foodDays: await readFoodDays(db, userId, addDays(flatSince, 1), today),
        targets:
          profile === null || proteinG === null ? null : { proteinG, kcal: profile.kcalTarget },
        phase: profile?.phase ?? null,
      })
      const stamp = now.toISOString()
      const row = {
        id: serverRowId(now),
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
      }
      const id = await claim(db, row, flatSince)
      if (id === null) continue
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
        // Over the daily cap, or the provider was down, so nothing was paid
        // for: a later workout tries again.
        if (result.outcome === 'capped' || result.outcome === 'provider_error') {
          await db
            .delete(plateauAnalyses)
            .where(and(eq(plateauAnalyses.userId, userId), eq(plateauAnalyses.id, id)))
        } else {
          // Kept without text for good, so it raises the alarm.
          log.error('plateau analysis without text', { userId, outcome: result.outcome })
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
