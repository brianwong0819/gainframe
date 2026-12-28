// AWS Lambda entry point of the admin function (ADR-0013), bundled by
// rolldown.config.ts. CloudFront forwards `/api/admin/*` to its function URL.
import { handle } from '@hono/aws-lambda'

import { createKeyCache, fetchJwks, requireUser } from '../auth.ts'
import { createDatabase, createPool } from '../db/client.ts'
import { loadAdminEnv, readRelease } from '../env.ts'
import { createLogger } from '../log.ts'
import { getParameter } from '../parameters.ts'
import { createAdminApp } from './app.ts'
import { cognitoDirectory } from './directory.ts'
import { cloudWatchTraffic } from './traffic.ts'

const log = createLogger({ release: readRelease(process.env) })
const env = await loadAdminEnv(process.env, getParameter)

export const handler = handle(
  createAdminApp({
    log,
    requireAdmin: requireUser(env.auth, createKeyCache(fetchJwks(env.auth.issuer))),
    db: createDatabase(createPool(env.databaseUrl, log)),
    directory: cognitoDirectory(env.appIssuer),
    readTraffic: cloudWatchTraffic(env.requestFunctions, env.errorNamespace),
  }),
)
