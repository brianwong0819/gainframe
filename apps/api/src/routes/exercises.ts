import {
  type ApiError,
  exerciseLookupRequestSchema,
  type ExerciseLookupResponse,
} from '@gainframe/shared'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

import type { AiResult, createAi } from '../ai/generate.ts'
import type { AppEnv } from '../context.ts'
import { errorBody } from '../error-body.ts'
import { lookUpExercise } from '../exercises/lookup.ts'

type Failure = Exclude<AiResult<unknown>, { ok: true }>['outcome']

// How each failed lookup reaches the device; each one leaves the plain new
// exercise form.
const FAILURES: Record<
  Failure,
  { status: ContentfulStatusCode; code: ApiError['error']['code']; message: string }
> = {
  capped: { status: 429, code: 'ai_capped', message: 'Daily lookup limit reached' },
  refused: { status: 422, code: 'ai_refused', message: 'The model declined this name' },
  timeout: { status: 504, code: 'ai_timeout', message: 'The lookup took too long' },
  invalid: { status: 502, code: 'ai_failed', message: 'The lookup was not usable' },
  provider_error: {
    status: 503,
    code: 'ai_unavailable',
    message: 'The model could not be reached',
  },
}

// A name of up to 80 characters and the JSON around it stay far below this.
const LOOKUP_BODY_BYTES_MAX = 1024

// POST /api/exercises/lookup (M1-16): what a typed exercise name the library
// search did not find is, as a built-in exercise or the values of a new one.
// Only members of the AI group may call it; the user comes from the token.
export function exerciseRoutes(generate: ReturnType<typeof createAi>) {
  return new Hono<AppEnv>().post(
    '/lookup',
    async (c, next) => {
      // Only members of AI_GROUP may spend model calls ("Who can use AI" in docs/ai.md).
      if (c.var.aiAllowed !== true) {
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
    },
    bodyLimit({
      maxSize: LOOKUP_BODY_BYTES_MAX,
      onError: (c: Context<AppEnv>) =>
        c.json(errorBody('invalid_request', 'Name too long', c.var.requestId), 413),
    }),
    async (c) => {
      const { userId } = c.var
      if (userId === undefined) throw new Error('exercise route reached without requireUser')
      const body = exerciseLookupRequestSchema.safeParse(await c.req.json().catch(() => undefined))
      if (!body.success) {
        return c.json(errorBody('invalid_request', 'Invalid name', c.var.requestId), 400)
      }
      const result = await lookUpExercise(generate, {
        userId,
        log: c.var.log,
        name: body.data.name,
      })
      if (!result.ok) {
        const failure = FAILURES[result.outcome]
        return c.json(errorBody(failure.code, failure.message, c.var.requestId), failure.status)
      }
      const response: ExerciseLookupResponse = {
        answer: result.value,
        model: result.model,
        promptVersion: result.promptVersion,
      }
      return c.json(response)
    },
  )
}
