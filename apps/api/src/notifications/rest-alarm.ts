import type { RestAlarmRequest } from '@gainframe/shared'
import { and, eq, sql } from 'drizzle-orm'
import { z } from 'zod'

import type { Database } from '../db/client.ts'
import { pushSubscriptions, restAlarms } from '../db/schema.ts'
import type { Logger } from '../log.ts'
import { notifyUser } from './subscriptions.ts'
import type { PushOptions, SendNotification } from './web-push.ts'

// The lock-screen alert at the end of a rest (M5-02, ADR-0005 layer 3). The
// device sends the rest's end to PUT /api/notifications/rest; the API stores
// it in `rest_alarms` and starts the rest alarm job, an asynchronous
// invocation of the jobs function, which waits for that second and pushes.
// EventBridge Scheduler is not used here: its one-time schedules fire within
// a minute of their time, too late for a 90-second rest.
export const restAlarmConfig = {
  // How often the waiting job checks that its rest still holds, so a rest
  // that moved or ended stops its job within this time.
  checkEveryMs: 5000,
  // A rest ending further ahead is refused: the longest rest an exercise
  // takes is an hour (`restSecondsSchema`), plus room for +15 s taps.
  maxAheadS: 2 * 3600,
  // When the jobs function has less time than this left, the job hands the
  // wait to a new invocation instead (the function's timeout is 15 minutes).
  handOverMs: 30_000,
  // A rest alert is worth nothing a minute after the rest ended.
  push: { ttlS: 60, urgency: 'high' } satisfies PushOptions,
  // A tap on the alert opens the running workout.
  path: '/workout/session',
}

// `setAt` is the row's `updatedAt` as this job's request wrote it: every
// request gives the row a new one, so only the latest request's job waits on,
// also when the end is the same as before.
export const restAlarmJobSchema = z.strictObject({
  job: z.literal('rest-alarm'),
  userId: z.string().min(1),
  endsAt: z.iso.datetime(),
  setAt: z.iso.datetime(),
})
export type RestAlarmJob = z.infer<typeof restAlarmJobSchema>

export const isRestAlarmJob = (event: unknown): event is RestAlarmJob =>
  restAlarmJobSchema.safeParse(event).success

/** Starts the rest alarm job without waiting for it (lambda.ts, dev.ts). */
export type StartRestAlarm = (job: RestAlarmJob) => Promise<void>

export type SetRestAlarmResult = 'started' | 'cleared' | 'no_devices' | 'too_far'

/**
 * Records the user's rest end and starts its job, or clears it when the rest
 * ended or is already over. A user with no device to notify gets no job.
 */
export async function setRestAlarm(
  db: Database,
  start: StartRestAlarm,
  userId: string,
  request: RestAlarmRequest,
  now: Date,
): Promise<SetRestAlarmResult> {
  const clear = () => db.delete(restAlarms).where(eq(restAlarms.userId, userId))
  if (request.endsAt === null || Date.parse(request.endsAt) <= now.getTime()) {
    await clear()
    return 'cleared'
  }
  if (Date.parse(request.endsAt) - now.getTime() > restAlarmConfig.maxAheadS * 1000) {
    return 'too_far'
  }
  const [device] = await db
    .select({ endpoint: pushSubscriptions.endpoint })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .limit(1)
  if (device === undefined) {
    await clear()
    return 'no_devices'
  }
  const endsAt = new Date(request.endsAt).toISOString()
  const values = { endsAt, title: request.title, body: request.body, updatedAt: now.toISOString() }
  const [row] = await db
    .insert(restAlarms)
    .values({ userId, ...values })
    .onConflictDoUpdate({
      target: restAlarms.userId,
      set: {
        ...values,
        // Later than the stored one even within a millisecond or across two
        // servers' clocks, so it always supersedes the job before.
        updatedAt: sql`greatest(excluded.updated_at, ${restAlarms.updatedAt} + interval '1 millisecond')`,
      },
    })
    .returning({ setAt: restAlarms.updatedAt })
  if (row === undefined) throw new Error('rest alarm upsert returned no row')
  await start({ job: 'rest-alarm', userId, endsAt, setAt: row.setAt })
  return 'started'
}

export interface RestAlarmDeps {
  db: Database
  send: SendNotification
  start: StartRestAlarm
  log: Logger
  now?: () => Date
  sleep?: (ms: number) => Promise<void>
  // The time the invocation has left (`getRemainingTimeInMillis`).
  remainingMs: () => number
}

export type RestAlarmOutcome = 'sent' | 'superseded' | 'handed_over'

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

/**
 * Waits for the rest's end and pushes the alert, unless the user's row stops
 * being the one this job was started for (the rest moved, ended, was cleared
 * or was sent again, which starts a job of its own). The row is
 * deleted when the alert goes out, so a repeated invocation sends nothing.
 */
export async function runRestAlarm(
  { db, send, start, log, now = () => new Date(), sleep = wait, remainingMs }: RestAlarmDeps,
  job: RestAlarmJob,
): Promise<RestAlarmOutcome> {
  const endsAtMs = Date.parse(job.endsAt)
  const current = and(
    eq(restAlarms.userId, job.userId),
    eq(restAlarms.endsAt, job.endsAt),
    eq(restAlarms.updatedAt, job.setAt),
  )
  for (;;) {
    const [row] = await db.select().from(restAlarms).where(current)
    if (row === undefined) return 'superseded'
    const leftMs = endsAtMs - now().getTime()
    if (leftMs <= 0) {
      const [claimed] = await db.delete(restAlarms).where(current).returning()
      if (claimed === undefined) return 'superseded'
      const result = await notifyUser(
        db,
        send,
        log,
        job.userId,
        { title: claimed.title, body: claimed.body, path: restAlarmConfig.path },
        restAlarmConfig.push,
      )
      log.info('rest alarm sent', { userId: job.userId, lateMs: -leftMs, ...result })
      return 'sent'
    }
    if (remainingMs() < restAlarmConfig.handOverMs + restAlarmConfig.checkEveryMs) {
      await start(job)
      return 'handed_over'
    }
    await sleep(Math.min(leftMs, restAlarmConfig.checkEveryMs))
  }
}
