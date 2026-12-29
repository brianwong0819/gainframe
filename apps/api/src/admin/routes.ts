import {
  adminAccountSchema,
  type AdminChange,
  adminChangeSchema,
  type AdminOverview,
} from '@gainframe/shared'
import { Hono } from 'hono'

import type { AppEnv } from '../context.ts'
import type { Database } from '../db/client.ts'
import { errorBody } from '../error-body.ts'
import {
  adminAccount,
  answerAiRequest,
  pauseBackup,
  readUse,
  resumeBackup,
  saveLimit,
  totalAiUse,
} from './accounts.ts'
import type { Directory, DirectoryUser } from './directory.ts'
import { type ReadTraffic, trafficDays } from './traffic.ts'

export interface AdminRouteDeps {
  db: Database
  directory: Directory
  readTraffic: ReadTraffic
  now?: () => Date
}

export function adminRoutes({
  db,
  directory,
  readTraffic,
  now = () => new Date(),
}: AdminRouteDeps) {
  async function apply({ id, username }: DirectoryUser, change: AdminChange) {
    if ('aiAllowed' in change) {
      await directory.setAiAllowed(username, change.aiAllowed)
      return answerAiRequest(db, id, null)
    }
    if ('aiRequest' in change) return answerAiRequest(db, id, now())
    if ('limitMb' in change) return saveLimit(db, id, change.limitMb)
    return change.backupPaused ? pauseBackup(db, id, now()) : resumeBackup(db, id)
  }

  return new Hono<AppEnv>()
    .get('/overview', async (c) => {
      const asOf = now()
      const [users, members, use, traffic] = await Promise.all([
        directory.listUsers(),
        directory.aiMembers(),
        readUse(db, asOf),
        readTraffic(asOf),
      ])
      const accounts = users
        .map((user) => adminAccount(user, use, members.has(user.id)))
        .sort((a, b) => (b.lastSeenAt ?? '').localeCompare(a.lastSeenAt ?? ''))
      return c.json({
        asOf: asOf.toISOString(),
        days: trafficDays(traffic, asOf),
        databaseBytes: use.databaseBytes,
        ai: totalAiUse(use),
        accounts,
      } satisfies AdminOverview)
    })
    .patch('/accounts/:id', async (c) => {
      const id = adminAccountSchema.shape.id.safeParse(c.req.param('id'))
      const change = adminChangeSchema.safeParse(await c.req.json().catch(() => undefined))
      if (!id.success || !change.success) {
        return c.json(errorBody('invalid_request', 'Invalid change', c.var.requestId), 400)
      }
      const user = await directory.findUser(id.data)
      if (user === null) {
        return c.json(errorBody('not_found', 'No such account', c.var.requestId), 404)
      }
      await apply(user, change.data)
      c.var.log.info('admin change', { account: user.id, ...change.data })
      return c.body(null, 204)
    })
}
