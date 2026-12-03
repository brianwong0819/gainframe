// Local development server. In AWS the same app runs on Lambda (M0-08).
import { serve } from '@hono/node-server'

import { cognitoIdentityDeleter } from './account/identity.ts'
import { configuredProvider } from './ai/claude.ts'
import { aiConfig } from './ai/config.ts'
import { createAi } from './ai/generate.ts'
import { usageStore } from './ai/usage.ts'
import { createApp } from './app.ts'
import { createKeyCache, fetchJwks, requireUser } from './auth.ts'
import { checkDatabase } from './database-check.ts'
import { createDatabase, createPool, pingDatabase } from './db/client.ts'
import { parseEnv, readRelease } from './env.ts'
import { createLogger } from './log.ts'
import { configuredNotifier } from './notifications/web-push.ts'

const port = 8787

const log = createLogger({ release: readRelease(process.env) })
const env = parseEnv(process.env)
const pool = createPool(env.DATABASE_URL, log)
const auth = { issuer: env.AUTH_ISSUER, clientId: env.AUTH_CLIENT_ID }
const db = createDatabase(pool)
const app = createApp({
  log,
  requireUser: requireUser(auth, createKeyCache(fetchJwks(auth.issuer))),
  db,
  // Needs AWS credentials allowed to delete users in the dev pool.
  deleteIdentity: cognitoIdentityDeleter(auth.issuer),
  // Needs ANTHROPIC_API_KEY in .env, or AWS credentials allowed to call
  // Bedrock when that is the provider (docs/ai.md).
  generate: createAi({
    provider: configuredProvider({
      provider: aiConfig.provider,
      region: aiConfig.region,
      anthropicApiKey: env.ANTHROPIC_API_KEY,
    }),
    usage: usageStore(db),
  }),
  // Needs VAPID_PRIVATE_KEY in .env (apps/api/.env.example).
  notifier: configuredNotifier(env.VAPID_PRIVATE_KEY),
})

serve({ fetch: app.fetch, port }, (info) => {
  log.info('api listening', { url: `http://localhost:${String(info.port)}/api/health` })
  void checkDatabase(() => pingDatabase(pool), log)
})
