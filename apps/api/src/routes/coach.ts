import { coachRequestSchema } from '@gainframe/shared'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { streamSSE } from 'hono/streaming'

import type { createCoach } from '../coach/answer.ts'
import { coachToolContext } from '../coach/tools.ts'
import type { AppEnv } from '../context.ts'
import type { Database } from '../db/client.ts'
import { errorBody } from '../error-body.ts'
import { errorFields } from '../log.ts'

// A question, three earlier turns and the JSON around them stay far below this.
const COACH_BODY_BYTES_MAX = 16_384

// POST /api/coach (M6-03): the coach's answer to one question, streamed as
// server-sent events (`coachEventSchema`). Refusals that need no model call
// (not in AI_GROUP, invalid body, daily cap) are plain JSON errors before the
// stream starts; once it has started, a failure is an `error` event. The user
// comes from the token, and the tools read only that user's rows.
export function coachRoutes(db: Database, coach: ReturnType<typeof createCoach>) {
  return new Hono<AppEnv>().post(
    '/',
    bodyLimit({
      maxSize: COACH_BODY_BYTES_MAX,
      onError: (c: Context<AppEnv>) =>
        c.json(errorBody('invalid_request', 'Question too long', c.var.requestId), 413),
    }),
    async (c) => {
      const { userId, log, requestId } = c.var
      if (userId === undefined) throw new Error('coach route reached without requireUser')
      // Only members of AI_GROUP may spend model calls ("Who can use AI" in docs/ai.md).
      if (c.var.aiAllowed !== true) {
        return c.json(
          errorBody('ai_not_enabled', 'AI features are not enabled for this account', requestId),
          403,
        )
      }
      const body = coachRequestSchema.safeParse(await c.req.json().catch(() => undefined))
      if (!body.success) {
        return c.json(errorBody('invalid_request', 'Invalid question', requestId), 400)
      }
      const key = await coach.reserve(userId, log)
      if (key === null) {
        return c.json(errorBody('ai_capped', 'Daily coach limit reached', requestId), 429)
      }
      const context = coachToolContext({
        db,
        userId,
        today: body.data.today,
        locale: body.data.locale,
      })
      return streamSSE(
        c,
        async (stream) => {
          // Events are written in the order they are emitted.
          let written = Promise.resolve()
          await coach
            .answer(
              key,
              body.data,
              context,
              (event) => {
                written = written.then(() =>
                  stream.writeSSE({ event: event.type, data: JSON.stringify(event) }),
                )
              },
              log,
            )
            .finally(() => written)
        },
        (error) => {
          log.error('unhandled error', errorFields(error))
        },
      )
    },
  )
}
