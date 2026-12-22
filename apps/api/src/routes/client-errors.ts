import {
  CLIENT_ERROR_REPORT_BYTES_MAX,
  type ClientError,
  clientErrorReportSchema,
} from '@gainframe/shared'
import { sql } from 'drizzle-orm'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'

import type { AppEnv } from '../context.ts'
import type { Database } from '../db/client.ts'
import { clientErrorCounts } from '../db/schema.ts'
import { errorBody } from '../error-body.ts'

// Entries logged per user and UTC day. As many as a device keeps (its
// Diagnostics log holds the latest 200), so a device can always send them all.
export const CLIENT_ERRORS_PER_DAY = 200

// A crash on the device is logged as an error, so it reaches the alarm. A failed
// request (`api`) is a warning: the server logged its own side of it already,
// and a device that was offline reports many.
function level(error: ClientError): 'warn' | 'error' {
  return error.source === 'api' ? 'warn' : 'error'
}

// Adds a report's entries to the user's count for the UTC day and returns the
// count before it. One statement, so two reports at once cannot share a place
// under the cap. Entries over the cap count too: only the report that crosses
// it sees a count at or under the cap before and over it after.
async function countEntries(db: Database, userId: string, day: string, entries: number) {
  const [row] = await db
    .insert(clientErrorCounts)
    .values({ userId, day, entries })
    .onConflictDoUpdate({
      target: [clientErrorCounts.userId, clientErrorCounts.day],
      set: { entries: sql`${clientErrorCounts.entries} + ${entries}` },
    })
    .returning({ entries: clientErrorCounts.entries })
  if (row === undefined) throw new Error('client error count returned no row')
  return row.entries - entries
}

// POST /api/client-errors (M2-08): the Diagnostics entries a signed-in device
// recorded since its last report, one log line each with `source: web`. The
// user comes from the token (requireUser), never from the body. Entries over the
// daily cap are dropped with one `warn` line per user and day (M7-13), so one
// broken device cannot fill the logs or hold the alarm on. The answer is the
// same, so the device does not send them again.
export function clientErrorRoutes(db: Database, now: () => Date = () => new Date()) {
  return new Hono<AppEnv>().post(
    '/',
    bodyLimit({
      maxSize: CLIENT_ERROR_REPORT_BYTES_MAX,
      onError: (c: Context<AppEnv>) =>
        c.json(errorBody('invalid_request', 'Report too large', c.var.requestId), 413),
    }),
    async (c) => {
      const report = clientErrorReportSchema.safeParse(await c.req.json().catch(() => undefined))
      if (!report.success) {
        return c.json(errorBody('invalid_request', 'Invalid error report', c.var.requestId), 400)
      }
      const { errors } = report.data
      const { userId } = c.var
      if (userId === undefined) throw new Error('client error route without requireUser')
      const log = c.var.log.child({ source: 'web', userId })
      const before = await countEntries(db, userId, now().toISOString().slice(0, 10), errors.length)
      const left = Math.max(0, CLIENT_ERRORS_PER_DAY - before)
      for (const error of errors.slice(0, left)) {
        log[level(error)]('client error', {
          clientSource: error.source,
          errorMessage: error.message,
          stack: error.stack,
          clientRoute: error.route,
          clientRelease: error.release,
          at: error.at,
        })
      }
      if (before <= CLIENT_ERRORS_PER_DAY && errors.length > left) {
        log.warn('client errors over the daily cap', { cap: CLIENT_ERRORS_PER_DAY })
      }
      return c.json({ received: errors.length })
    },
  )
}
