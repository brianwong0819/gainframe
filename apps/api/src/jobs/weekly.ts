import {
  addDays,
  dailyProteinG,
  hasActivity,
  lighterReportWeek,
  loadRules,
  reportFoodStart,
  reportWeekStart,
  summarizeHistory,
  toLocalDate,
  type WeeklyReport,
  weeklyReportReplySchema,
  type WeeklySnapshot,
  weeklySnapshot,
} from '@gainframe/shared'
import { and, desc, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'

import * as weeklyV1 from '../../prompts/weekly/v1.ts'
import * as weeklyV2 from '../../prompts/weekly/v2.ts'
import * as weeklyV3 from '../../prompts/weekly/v3.ts'
import { aiConfig } from '../ai/config.ts'
import type { AiResult, createAi } from '../ai/generate.ts'
import type { ListAiMembers } from '../ai/members.ts'
import type { Database } from '../db/client.ts'
import { profiles, weeklySummaries } from '../db/schema.ts'
import { errorFields, type Logger } from '../log.ts'
import { messages } from '../notifications/messages.ts'
import { notifyUser } from '../notifications/subscriptions.ts'
import type { PushOptions, SendNotification } from '../notifications/web-push.ts'
import { AccountGone, claimServerVersion, nextServerVersion, serverRowId } from './server-rows.ts'
import { readFoodDays, readMeasurements, readUser, readWeights } from './user-data.ts'

// The weekly report (M5-06): EventBridge Scheduler starts the weekly job on
// Monday at 08:00 Malaysia time (infra/modules/scheduler). For each user with
// a time zone, it computes the last full week of that zone
// (`weeklySnapshot`), stores it in `weekly_summaries`, asks the model to
// write it up for a member of the `ai` group, and pushes. Everyone else gets
// the figures without text, and so does a lighter week (M9-10): the device
// shows a fixed line for it, since the model would call its fewer sets a loss.
// A week already stored is skipped, so a manual run (`{ "job": "weekly" }`)
// repeats nothing.
export const weeklyJobConfig = {
  // Read during the week; stale once the next report is due.
  push: { ttlS: 3 * 24 * 3600, urgency: 'normal' } satisfies PushOptions,
  // A tap opens Today, which shows the report.
  path: '/',
}

export const weeklyJobSchema = z.strictObject({ job: z.literal('weekly') })
export type WeeklyJob = z.infer<typeof weeklyJobSchema>

export const isWeeklyJob = (event: unknown): event is WeeklyJob =>
  weeklyJobSchema.safeParse(event).success

export interface WeeklyJobDeps {
  db: Database
  generate: ReturnType<typeof createAi>
  aiMembers: ListAiMembers
  // Null without a VAPID key: the report is stored but not announced.
  send: SendNotification | null
  log: Logger
  now: Date
}

export interface WeeklyRun {
  // Users with a time zone.
  users: number
  // Reports stored, and those with the model's text.
  written: number
  reported: number
  failed: number
}

interface WeeklyPrompt {
  system: (snapshot: WeeklySnapshot) => string
  request: (snapshot: WeeklySnapshot) => string
}

const PROMPTS = { 1: weeklyV1, 2: weeklyV2, 3: weeklyV3 } as const

// A released prompt version; the eval compares them (`pnpm eval:summary`).
export function weeklyPrompt(version: number): WeeklyPrompt {
  if (version !== 1 && version !== 2 && version !== 3) {
    throw new Error(`No weekly prompt version ${String(version)}`)
  }
  return PROMPTS[version]
}

/**
 * The model's report of a week, in both languages, with every number a
 * reference to a fact of `snapshot` that code fills in ("Prompts" in
 * docs/ai.md). `userId` comes from the `ai` group's member list that the job
 * reads, never from the model.
 */
export function writeWeeklyReport(
  generate: ReturnType<typeof createAi>,
  input: { userId: string; log: Logger; snapshot: WeeklySnapshot },
): Promise<AiResult<WeeklyReport>> {
  const { system, request } = weeklyPrompt(aiConfig.features.weekly.promptVersion)
  return generate({
    feature: 'weekly',
    userId: input.userId,
    log: input.log,
    system: system(input.snapshot),
    content: [{ type: 'text', text: request(input.snapshot) }],
    schema: weeklyReportReplySchema(input.snapshot.facts),
  })
}

/** Writes last week's report for every user with a time zone. */
export async function runWeeklyJob(deps: WeeklyJobDeps): Promise<WeeklyRun> {
  const { db, log } = deps
  const run: WeeklyRun = { users: 0, written: 0, reported: 0, failed: 0 }
  log.info('weekly job started')
  // Without the member list, everyone still gets the figures.
  const members = await deps.aiMembers().catch((error: unknown) => {
    log.error('ai members not read', errorFields(error))
    return new Set<string>()
  })
  const zones = await db
    .selectDistinctOn([profiles.userId], { userId: profiles.userId, timeZone: profiles.timeZone })
    .from(profiles)
    .where(isNull(profiles.deletedAt))
    .orderBy(profiles.userId, desc(profiles.updatedAt))
  for (const { userId, timeZone } of zones) {
    if (timeZone === null) continue
    run.users += 1
    try {
      const outcome = await reportUser(deps, { userId, timeZone, ai: members.has(userId) })
      if (outcome === 'skipped') continue
      run.written += 1
      if (outcome === 'reported') run.reported += 1
    } catch (error) {
      run.failed += 1
      log.error('weekly report failed', { userId, ...errorFields(error) })
    }
  }
  log.info('weekly job finished', { ...run })
  return run
}

async function reportUser(
  deps: WeeklyJobDeps,
  user: { userId: string; timeZone: string; ai: boolean },
): Promise<'skipped' | 'written' | 'reported'> {
  const { db, log, now } = deps
  const { userId } = user
  const weekStart = reportWeekStart(toLocalDate(now.toISOString(), user.timeZone))
  const weekEnd = addDays(weekStart, 6)
  const [stored] = await db
    .select({ id: weeklySummaries.id })
    .from(weeklySummaries)
    .where(and(eq(weeklySummaries.userId, userId), eq(weeklySummaries.weekStart, weekStart)))
  if (stored !== undefined) return 'skipped'

  const { log: training, custom, profile } = await readUser(db, userId)
  const weights = await readWeights(db, userId)
  const proteinG =
    profile === null
      ? null
      : dailyProteinG(profile, weights.findLast(({ localDate }) => localDate <= weekEnd)?.weightKg)
  const snapshot = weeklySnapshot({
    weekStart,
    entries: summarizeHistory({ ...training, load: loadRules(custom) }),
    workouts: training.workouts,
    sets: training.sets,
    muscles: training.muscles,
    lighterWeeks: training.lighterWeeks,
    weights,
    measurements: await readMeasurements(db, userId),
    foodDays: await readFoodDays(db, userId, reportFoodStart(weekStart), weekEnd),
    targets: profile === null || proteinG === null ? null : { proteinG, kcal: profile.kcalTarget },
    phase: profile?.phase ?? null,
  })
  if (!hasActivity(snapshot)) return 'skipped'

  const id = serverRowId(now)
  if (!(await claim(db, { id, userId, weekStart, snapshot, now }))) return 'skipped'
  let outcome: 'written' | 'reported' = 'written'
  if (user.ai && !lighterReportWeek(training.lighterWeeks, training.workouts, weekStart)) {
    const result = await writeWeeklyReport(deps.generate, { userId, log, snapshot })
    if (result.ok) {
      await store(db, userId, id, {
        report: result.value,
        model: result.model,
        promptVersion: result.promptVersion,
        now,
      })
      outcome = 'reported'
    } else {
      // Never written again, so it raises the alarm; the cap is an expected limit.
      const level = result.outcome === 'capped' ? 'warn' : 'error'
      log[level]('weekly report without text', { userId, outcome: result.outcome })
    }
  }
  if (deps.send !== null) {
    const { facts } = snapshot
    const sent = await notifyUser(
      db,
      deps.send,
      log,
      userId,
      (locale) => ({
        title: messages[locale].weeklyTitle,
        body: messages[locale].weeklyBody({
          workouts: facts.workouts?.value ?? 0,
          sets: facts.sets_done?.value ?? 0,
          onTargetDays: facts.on_target_days?.value ?? null,
          loggedDays: facts.logged_days?.value ?? 0,
        }),
        path: weeklyJobConfig.path,
      }),
      weeklyJobConfig.push,
    )
    log.info('weekly report sent', { userId, ...sent })
  }
  return outcome
}

// Writes the row without text (server-rows.ts). False when the week already
// has a row, or the account is gone.
async function claim(
  db: Database,
  row: { id: string; userId: string; weekStart: string; snapshot: WeeklySnapshot; now: Date },
): Promise<boolean> {
  const stamp = row.now.toISOString()
  const insert = db.transaction(async (tx) => {
    const serverVersion = await claimServerVersion(tx, row.userId)
    const inserted = await tx
      .insert(weeklySummaries)
      .values({
        id: row.id,
        userId: row.userId,
        createdAt: stamp,
        updatedAt: stamp,
        deletedAt: null,
        serverVersion,
        weekStart: row.weekStart,
        snapshot: row.snapshot,
        report: null,
        model: null,
        promptVersion: null,
      })
      .onConflictDoNothing()
      .returning({ id: weeklySummaries.id })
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
  fields: { report: WeeklyReport; model: string; promptVersion: number; now: Date },
) {
  await db.transaction(async (tx) => {
    const serverVersion = await nextServerVersion(tx, userId)
    if (serverVersion === null) return
    await tx
      .update(weeklySummaries)
      .set({
        report: fields.report,
        model: fields.model,
        promptVersion: fields.promptVersion,
        updatedAt: fields.now.toISOString(),
        serverVersion,
      })
      .where(and(eq(weeklySummaries.userId, userId), eq(weeklySummaries.id, id)))
  })
}
