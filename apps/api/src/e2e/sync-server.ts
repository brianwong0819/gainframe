/**
 * The real API (the Hono app over the sync routes) on CI's Postgres, started
 * as a process by the sync spec, which reads the port from the `api listening` log line. Only sign-in is replaced: a token's `sub` is its user, since the
 * Cognito signature check has its own tests (`auth.test.ts`).
 * The tokens are `header.<base64url JSON with sub>.signature` (`signInAs` in
 * the web app's e2e/seed.ts); each test uses a user of its own, so specs share
 * the database safely (L-040).
 */
import { tokenFromHeader, TOKEN_HEADER } from '@gainframe/shared'
import { serve } from '@hono/node-server'
import type { MiddlewareHandler } from 'hono'
import { z } from 'zod'

import { createApp } from '../app.ts'
import type { AppEnv } from '../context.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { createLogger } from '../log.ts'

const payloadSchema = z.object({ sub: z.string().min(1) })

const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = tokenFromHeader(c.req.header(TOKEN_HEADER))
  const part = token?.split('.')[1]
  if (part === undefined) return c.json({ error: { code: 'unauthorized' } }, 401)
  const { sub } = payloadSchema.parse(JSON.parse(Buffer.from(part, 'base64url').toString()))
  c.set('userId', sub)
  c.set('username', sub)
  return next()
}

const databaseUrl = process.env.DATABASE_URL
if (databaseUrl === undefined) throw new Error('DATABASE_URL is required')

const log = createLogger({ release: 'e2e' })
const app = createApp({
  log,
  requireUser,
  db: createDatabase(createPool(databaseUrl, log)),
  deleteIdentity: () => Promise.resolve(),
  generate: () => Promise.reject(new Error('no AI in the sync spec')),
  coach: {
    reserve: () => Promise.reject(new Error('no coach in the sync spec')),
    answer: () => Promise.reject(new Error('no coach in the sync spec')),
  },
  isAiMember: () => Promise.resolve(false),
  notifier: null,
  startRestAlarm: () => Promise.resolve(),
  startPlateauJob: () => Promise.resolve(),
})

// The port is logged for the spec that started this process.
serve({ fetch: app.fetch, port: 0 }, (info) => {
  log.info('api listening', { port: info.port })
})
