import {
  pushRequestSchema,
  type PushResponse,
  type PushResult,
  SYNC_VERSION_HEADER,
} from '@gainframe/shared'
import { type Context, Hono, type MiddlewareHandler } from 'hono'
import { z } from 'zod'

import type { IsAiMember } from '../ai/members.ts'
import { type AppEnv, signedInUser, signedInUsername } from '../context.ts'
import type { Database } from '../db/client.ts'
import { errorBody } from '../error-body.ts'
import type { StartPlateauJob } from '../jobs/plateau.ts'
import { errorFields } from '../log.ts'
import { pullRows } from '../sync/pull.ts'
import { AccountDeletedError, pushRows } from '../sync/push.ts'
import { markSeen } from '../sync/seen.ts'

// The oldest sync version this server accepts (ADR-0003). Raise it only when a
// change cannot be read by older apps; they then show "update the app".
// Versions 2 to 6 (M3-01, M3-02, M4-01, M3-11, M3-12) added tables, columns or
// values an older app fails to parse in a pull; version 7 the plan's
// `activatedAt`, which an older app would drop in a push; version 8 the
// exercise units table, which an older app fails to parse in a pull; version
// 9 the g/kg protein mode and version 10 the weight steps table, which an
// older app fails to parse in a pull; version 11 the profile's `timeZone` and
// `kcalTargetSetAt`, which an older app would clear in a push; version 12 the
// dismissals table, version 13 the plateau analyses and version 14 the weekly
// summaries, which an older app fails to parse in a pull; version 15 the
// progression setting, which an older app fails to parse in a pull; version 16
// the custom exercise's `cues`, which an older app would clear in a push;
// version 17 the exercise's `logType` and the set's time, distance, level and
// energy (M1-14), which an older app would clear in a push; version 18 the
// set's heart rate, incline and floors, likewise; version 19 the fact
// corrections (M9-02), which an older app fails to parse in a pull; version 20
// the body measurements (M4-18), version 21 the lighter weeks (M9-10) and
// version 22 the bar weights (M1-18), likewise; version 23 the dismissed card
// `plateau` (M4-20) and version 24 the longer weekly reports and plateau
// analyses (L-142), which an older app fails to parse in a pull; version 25 the
// goal weight (M4-26) and version 26 the weekly report's measured gain (M5-10),
// likewise.
const MIN_SYNC_VERSION = 26

// Distinct rejection paths kept in a push log line, enough to spot a pattern.
const LOGGED_ISSUES_MAX = 20

const versionSchema = z
  .string()
  .regex(/^\d{1,6}$/)
  .transform(Number)
const cursorSchema = z
  .string()
  .regex(/^\d{1,15}$/)
  .transform(Number)
  .default(0)

const requireSyncVersion: MiddlewareHandler<AppEnv> = async (c, next) => {
  const version = versionSchema.safeParse(c.req.header(SYNC_VERSION_HEADER))
  if (!version.success || version.data < MIN_SYNC_VERSION) {
    return c.json(errorBody('update_required', 'Update the app to sync', c.var.requestId), 426)
  }
  return next()
}

function invalidRequest(c: Context<AppEnv>, error: z.ZodError) {
  c.var.log.warn('invalid sync request', {
    issues: error.issues
      .slice(0, LOGGED_ISSUES_MAX)
      .map((issue) => issue.path.join('.'))
      .join(', '),
  })
  return c.json(errorBody('invalid_request', 'Invalid sync request', c.var.requestId), 400)
}

// A pushed workout that has ended: the last workout the plateau job may judge.
const finishedWorkout = ({ table, row }: { table: string; row: Record<string, unknown> }) =>
  table === 'workouts' && typeof row.endedAt === 'string'

export function syncRoutes(
  db: Database,
  startPlateauJob: StartPlateauJob,
  isAiMember: IsAiMember,
  now: () => Date = () => new Date(),
) {
  return new Hono<AppEnv>()
    .use(requireSyncVersion)
    .post('/push', async (c) => {
      const request = pushRequestSchema.safeParse(await c.req.json().catch(() => undefined))
      if (!request.success) return invalidRequest(c, request.error)
      const { rows } = request.data
      let results: PushResult[]
      try {
        results = await pushRows(db, signedInUser(c), rows, now())
      } catch (error) {
        if (!(error instanceof AccountDeletedError)) throw error
        c.var.log.info('sync push refused: account deleted')
        return c.json(errorBody('unauthorized', 'Account deleted', c.var.requestId), 401)
      }

      // Counts and issue paths only: row contents are personal data.
      const count = (status: string) => results.filter((result) => result.status === status).length
      const issues = new Set<string>()
      results.forEach((result, index) => {
        if (result.status !== 'rejected') return
        for (const path of result.issues)
          issues.add(`${rows[index]?.table ?? ''}.${path} ${result.reason}`)
      })
      c.var.log.info('sync push', {
        received: rows.length,
        applied: count('applied'),
        ignored: count('ignored'),
        rejected: count('rejected'),
        rejectedIssues: [...issues].slice(0, LOGGED_ISSUES_MAX).join(', '),
      })
      // A finished workout may complete a plateau (M5-05); only members of the
      // `ai` group get the analysis. The push succeeds whether or not it starts.
      const finished = rows.some(
        (row, index) => results[index]?.status === 'applied' && finishedWorkout(row),
      )
      if (finished) {
        try {
          if (await isAiMember(signedInUsername(c))) {
            await startPlateauJob({ job: 'plateau', userId: signedInUser(c) })
          }
        } catch (error) {
          c.var.log.error('plateau job not started', errorFields(error))
        }
      }
      return c.json({ results } satisfies PushResponse)
    })
    .get('/pull', async (c) => {
      const cursor = cursorSchema.safeParse(c.req.query('cursor'))
      if (!cursor.success) return invalidRequest(c, cursor.error)
      await markSeen(db, signedInUser(c), now())
      return c.json(await pullRows(db, signedInUser(c), cursor.data))
    })
}
