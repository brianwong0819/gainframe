// Local development server. In AWS the same app runs on Lambda (M0-08).
import { serve } from '@hono/node-server'

import { cognitoIdentityDeleter } from './account/identity.ts'
import { configuredProvider } from './ai/claude.ts'
import { aiConfig } from './ai/config.ts'
import { createAi } from './ai/generate.ts'
import { cognitoIsAiMember } from './ai/members.ts'
import { usageStore } from './ai/usage.ts'
import { createApp } from './app.ts'
import { createCoach } from './coach/answer.ts'
import { createKeyCache, fetchJwks, requireUser } from './auth.ts'
import { checkDatabase } from './database-check.ts'
import { createDatabase, createPool, pingDatabase } from './db/client.ts'
import { parseEnv, readRelease } from './env.ts'
import { createLogger, errorFields } from './log.ts'
import { runPlateauJob, type StartPlateauJob } from './jobs/plateau.ts'
import { runRestAlarm, type StartRestAlarm } from './notifications/rest-alarm.ts'
import { configuredNotifier } from './notifications/web-push.ts'

const port = 8787

const log = createLogger({ release: readRelease(process.env) })
const env = parseEnv(process.env)
const pool = createPool(env.DATABASE_URL, log)
const auth = { issuer: env.AUTH_ISSUER, clientId: env.AUTH_CLIENT_ID }
const db = createDatabase(pool)
// Needs VAPID_PRIVATE_KEY in .env (apps/api/.env.example).
const notifier = configuredNotifier(env.VAPID_PRIVATE_KEY)
// Locally the rest alarm job runs in this process rather than in a jobs function.
const startRestAlarm: StartRestAlarm = (job) => {
  if (notifier !== null) {
    const deps = {
      db,
      send: notifier.send,
      start: startRestAlarm,
      log,
      remainingMs: () => Number.POSITIVE_INFINITY,
    }
    runRestAlarm(deps, job).catch((error: unknown) => {
      log.error('rest alarm failed', errorFields(error))
    })
  }
  return Promise.resolve()
}
// Needs ANTHROPIC_API_KEY in .env, or AWS credentials allowed to call
// Bedrock when that is the provider (docs/ai.md).
const provider = configuredProvider({
  provider: aiConfig.provider,
  region: aiConfig.region,
  anthropicApiKey: env.ANTHROPIC_API_KEY,
})
const generate = createAi({ provider, usage: usageStore(db) })
const coach = createCoach({ provider, usage: usageStore(db) })
// The plateau job runs in this process too.
const startPlateauJob: StartPlateauJob = (job) => {
  const deps = { db, generate, send: notifier?.send ?? null, log, now: new Date() }
  runPlateauJob(deps, job).catch((error: unknown) => {
    log.error('plateau job failed', errorFields(error))
  })
  return Promise.resolve()
}
const app = createApp({
  log,
  requireUser: requireUser(auth, createKeyCache(fetchJwks(auth.issuer))),
  db,
  // Needs AWS credentials allowed to delete users in the dev pool.
  deleteIdentity: cognitoIdentityDeleter(auth.issuer),
  generate,
  coach,
  // Needs AWS credentials allowed to read the dev pool.
  isAiMember: cognitoIsAiMember(auth.issuer),
  notifier,
  startRestAlarm,
  startPlateauJob,
})

serve({ fetch: app.fetch, port }, (info) => {
  log.info('api listening', { url: `http://localhost:${String(info.port)}/api/health` })
  void checkDatabase(() => pingDatabase(pool), log)
})
