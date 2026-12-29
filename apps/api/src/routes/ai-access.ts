import type { AiAccess } from '@gainframe/shared'
import { Hono } from 'hono'

import { readAiRequest, requestAi } from '../account/ai-access.ts'
import type { IsAiMember } from '../ai/members.ts'
import { type AppEnv, signedInUser, signedInUsername } from '../context.ts'
import type { Database } from '../db/client.ts'
import { errorBody } from '../error-body.ts'
import { AccountDeletedError } from '../sync/push.ts'

// /api/ai-access (M6-08): whether the signed-in user may use AI, and their
// request for it. GET reads it when the app opens; POST asks for access, which
// grants nothing and calls no model. The user comes from the token.
export function aiAccessRoutes(
  db: Database,
  isAiMember: IsAiMember,
  now: () => Date = () => new Date(),
) {
  const allowed: AiAccess = { state: 'allowed' }
  return new Hono<AppEnv>()
    .get('/', async (c) => {
      if (await isAiMember(signedInUsername(c))) return c.json(allowed)
      return c.json(await readAiRequest(db, signedInUser(c), now()))
    })
    .post('/', async (c) => {
      if (await isAiMember(signedInUsername(c))) return c.json(allowed)
      try {
        const access = await requestAi(db, signedInUser(c), now())
        c.var.log.info('ai access requested', { state: access.state })
        return c.json(access)
      } catch (error) {
        if (!(error instanceof AccountDeletedError)) throw error
        return c.json(errorBody('unauthorized', 'Account deleted', c.var.requestId), 401)
      }
    })
}
