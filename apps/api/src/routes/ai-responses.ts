import type { ApiError } from '@gainframe/shared'
import type { Context, MiddlewareHandler } from 'hono'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

import type { AiResult } from '../ai/generate.ts'
import type { IsAiMember } from '../ai/members.ts'
import { type AppEnv, signedInUsername } from '../context.ts'
import { errorBody } from '../error-body.ts'

// Only members of AI_GROUP may spend model calls ("Who can use AI" in
// docs/ai.md). Every route that calls a model uses this; no other route pays
// for the look-up.
export function requireAi(isAiMember: IsAiMember): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!(await isAiMember(signedInUsername(c)))) {
      return c.json(
        errorBody(
          'ai_not_enabled',
          'AI features are not enabled for this account',
          c.var.requestId,
        ),
        403,
      )
    }
    return next()
  }
}

type Failure = Exclude<AiResult<unknown>, { ok: true }>['outcome']

export type AiFailureMessages = Record<Failure, string>

// How each failed call reaches the device: the same status and code whatever
// was asked, so a screen handles one set of codes.
const FAILURES: Record<Failure, { status: ContentfulStatusCode; code: ApiError['error']['code'] }> =
  {
    capped: { status: 429, code: 'ai_capped' },
    refused: { status: 422, code: 'ai_refused' },
    timeout: { status: 504, code: 'ai_timeout' },
    invalid: { status: 502, code: 'ai_failed' },
    provider_error: { status: 503, code: 'ai_unavailable' },
  }

export function aiFailure(c: Context<AppEnv>, outcome: Failure, messages: AiFailureMessages) {
  const { status, code } = FAILURES[outcome]
  return c.json(errorBody(code, messages[outcome], c.var.requestId), status)
}
