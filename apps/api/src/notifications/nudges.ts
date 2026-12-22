import {
  dailyProteinG,
  domainConfig,
  factCorrectionSchema,
  localHour,
  type LocalDate,
  proteinModeSchema,
  proteinNudge,
  proteinNudgeEndHour,
  setKindSchema,
  toLocalDate,
  workoutRunning,
} from '@gainframe/shared'
import { and, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '../db/client.ts'
import {
  bodyMetrics,
  factCorrections,
  mealItems,
  meals,
  nudges,
  planDays,
  profiles,
  pushSubscriptions,
  workouts,
  workoutSets,
} from '../db/schema.ts'
import { readUser } from '../jobs/user-data.ts'
import { errorFields, type Logger } from '../log.ts'
import { messages } from './messages.ts'
import { notifyUser } from './subscriptions.ts'
import type { SendNotification } from './web-push.ts'

// The nudge job (M5-03): EventBridge Scheduler starts it every 30 minutes in
// the evening, Malaysia time (infra/modules/scheduler). For each user with a
// device to notify and a time zone, inside the evening window of that zone
// (longer for a user who usually trains late, `proteinNudgeEndHour`), it runs
// the evening protein rule (`proteinNudge`, the push form of Today's verdict
// line) on the day's synced rows and pushes at most once a day, recorded in
// `nudges`.
export const nudgeConfig = {
  rule: 'protein_after_session',
  // Worth nothing once the evening is over: kept for a phone that is off at
  // most this long, and never past midnight.
  maxTtlS: 3 * 3600,
  // A tap opens Today, where the protein card lists foods to fill the gap.
  path: '/',
}

export const nudgeJobSchema = z.strictObject({ job: z.literal('nudges') })
export type NudgeJob = z.infer<typeof nudgeJobSchema>

export const isNudgeJob = (event: unknown): event is NudgeJob =>
  nudgeJobSchema.safeParse(event).success

export interface NudgeDeps {
  db: Database
  send: SendNotification
  log: Logger
  now: Date
}

export interface NudgeRun {
  // Users inside the evening window, checked against the rule.
  checked: number
  sent: number
  failed: number
}

/** Runs the evening protein rule for every user whose evening it is. */
export async function runNudges(deps: NudgeDeps): Promise<NudgeRun> {
  const { db, log, now } = deps
  const run: NudgeRun = { checked: 0, sent: 0, failed: 0 }
  log.info('nudge job started')
  // Each user's latest profile, for users with a device to notify.
  const latest = await db
    .selectDistinctOn([profiles.userId], {
      userId: profiles.userId,
      timeZone: profiles.timeZone,
      proteinMode: profiles.proteinMode,
      proteinValue: profiles.proteinValue,
    })
    .from(profiles)
    .where(
      and(
        isNull(profiles.deletedAt),
        inArray(
          profiles.userId,
          db.selectDistinct({ id: pushSubscriptions.userId }).from(pushSubscriptions),
        ),
      ),
    )
    .orderBy(profiles.userId, desc(profiles.updatedAt))
  const fromHour = domainConfig.proteinPace.toHour - domainConfig.proteinAfterSession.hoursBeforeEnd
  for (const profile of latest) {
    const { timeZone } = profile
    if (timeZone === null) continue
    try {
      const hour = localHour(now.toISOString(), timeZone)
      if (hour < fromHour || hour >= domainConfig.proteinNudgeWindow.latestHour) continue
      run.checked += 1
      const today = toLocalDate(now.toISOString(), timeZone)
      if (await checkUser(deps, { ...profile, timeZone, hour, today })) run.sent += 1
    } catch (error) {
      run.failed += 1
      log.error('nudge failed', { userId: profile.userId, ...errorFields(error) })
    }
  }
  log.info('nudge job finished', { ...run })
  return run
}

async function readEndHour(
  db: Database,
  { userId, timeZone, today }: { userId: string; timeZone: string; today: LocalDate },
) {
  const [{ log, custom }, corrections] = await Promise.all([
    readUser(db, userId),
    db.select().from(factCorrections).where(eq(factCorrections.userId, userId)),
  ])
  return proteinNudgeEndHour({
    today,
    timeZone,
    workouts: log.workouts,
    slots: log.slots,
    sets: log.sets,
    custom,
    corrections: z.array(factCorrectionSchema).parse(corrections),
  })
}

async function checkUser(
  { db, send, log, now }: NudgeDeps,
  user: {
    userId: string
    timeZone: string
    proteinMode: string
    proteinValue: number
    hour: number
    today: LocalDate
  },
): Promise<boolean> {
  const { userId, today } = user
  const key = and(
    eq(nudges.userId, userId),
    eq(nudges.rule, nudgeConfig.rule),
    eq(nudges.localDate, today),
  )
  const [sentToday] = await db.select({ sentAt: nudges.sentAt }).from(nudges).where(key)
  if (sentToday !== undefined) return false

  const dayWorkouts = await db
    .select()
    .from(workouts)
    .where(
      and(eq(workouts.userId, userId), eq(workouts.localDate, today), isNull(workouts.deletedAt)),
    )
    .orderBy(desc(workouts.startedAt))
  if (dayWorkouts.length === 0) return false
  const sets = await db
    .select({
      workoutId: workoutSets.workoutId,
      kind: workoutSets.kind,
      completedAt: workoutSets.completedAt,
    })
    .from(workoutSets)
    .where(
      and(
        eq(workoutSets.userId, userId),
        inArray(
          workoutSets.workoutId,
          dayWorkouts.map((workout) => workout.id),
        ),
        isNull(workoutSets.deletedAt),
        isNotNull(workoutSets.completedAt),
      ),
    )
  const running = dayWorkouts.some((workout) =>
    workoutRunning(
      workout,
      sets.flatMap((set) =>
        set.workoutId === workout.id && set.completedAt !== null ? [set.completedAt] : [],
      ),
      now.toISOString(),
    ),
  )
  const [eaten] = await db
    .select({ proteinG: sql<string | null>`sum(${mealItems.proteinG})` })
    .from(mealItems)
    .innerJoin(meals, eq(meals.id, mealItems.mealId))
    .where(
      and(
        eq(meals.userId, userId),
        eq(mealItems.userId, userId),
        eq(meals.localDate, today),
        isNull(meals.deletedAt),
        isNull(mealItems.deletedAt),
      ),
    )
  const [weighIn] = await db
    .select({ weightKg: bodyMetrics.weightKg })
    .from(bodyMetrics)
    .where(and(eq(bodyMetrics.userId, userId), isNull(bodyMetrics.deletedAt)))
    .orderBy(desc(bodyMetrics.measuredAt))
    .limit(1)
  const targetG = dailyProteinG(
    { proteinMode: proteinModeSchema.parse(user.proteinMode), proteinValue: user.proteinValue },
    weighIn?.weightKg,
  )
  if (targetG === null) return false
  // The learned routine only moves the end of the window, so the training log
  // is read only after the default end.
  const { toHour } = domainConfig.proteinPace
  const endHour = user.hour < toHour ? toHour : await readEndHour(db, user)
  const due = proteinNudge({
    sets: sets.map((set) => ({ kind: setKindSchema.parse(set.kind) })),
    eatenG: Number(eaten?.proteinG ?? 0),
    targetG,
    hour: user.hour,
    workoutRunning: running,
    endHour,
  })
  if (due === null) return false

  // The latest workout's plan day names the session, as on Today.
  const planDayId = dayWorkouts[0]?.planDayId ?? null
  const [planDay] =
    planDayId === null
      ? []
      : await db
          .select({ name: planDays.name })
          .from(planDays)
          .where(
            and(
              eq(planDays.userId, userId),
              eq(planDays.id, planDayId),
              isNull(planDays.deletedAt),
            ),
          )
  const snapshot = { ...due, gapG: Math.round(due.gapG), targetG, day: planDay?.name ?? null }
  // Claims the day first, so two overlapping runs push once.
  const [claimed] = await db
    .insert(nudges)
    .values({
      userId,
      rule: nudgeConfig.rule,
      localDate: today,
      snapshot,
      sentAt: now.toISOString(),
    })
    .onConflictDoNothing()
    .returning({ userId: nudges.userId })
  if (claimed === undefined) return false
  const result = await notifyUser(
    db,
    send,
    log,
    userId,
    (locale) => ({
      title: messages[locale].proteinNudgeTitle,
      body: messages[locale].proteinNudgeBody({
        day: snapshot.day,
        sets: snapshot.workingSets,
        gapG: snapshot.gapG,
      }),
      path: nudgeConfig.path,
    }),
    {
      ttlS: Math.min(nudgeConfig.maxTtlS, Math.round((24 - user.hour) * 3600)),
      urgency: 'normal',
    },
  )
  log.info('nudge sent', { userId, rule: nudgeConfig.rule, ...result })
  return true
}
