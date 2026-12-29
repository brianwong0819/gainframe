import { exerciseLookupRequestSchema, type ExerciseLookupResponse } from '@gainframe/shared'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'

import type { createAi } from '../ai/generate.ts'
import type { IsAiMember } from '../ai/members.ts'
import { type AppEnv, signedInUser } from '../context.ts'
import { errorBody } from '../error-body.ts'
import { lookUpExercise } from '../exercises/lookup.ts'
import { aiFailure, type AiFailureMessages, requireAi } from './ai-responses.ts'

// Each failed lookup leaves the plain new exercise form.
const FAILURE_MESSAGES: AiFailureMessages = {
  capped: 'Daily lookup limit reached',
  refused: 'The model declined this name',
  timeout: 'The lookup took too long',
  invalid: 'The lookup was not usable',
  provider_error: 'The model could not be reached',
}

// A name of up to 80 characters and the JSON around it stay far below this.
const LOOKUP_BODY_BYTES_MAX = 1024

// POST /api/exercises/lookup (M1-16): what a typed exercise name the library
// search did not find is, as a built-in exercise or the values of a new one.
// Only members of the AI group may call it; the user comes from the token.
export function exerciseRoutes(generate: ReturnType<typeof createAi>, isAiMember: IsAiMember) {
  return new Hono<AppEnv>().post(
    '/lookup',
    requireAi(isAiMember),
    bodyLimit({
      maxSize: LOOKUP_BODY_BYTES_MAX,
      onError: (c: Context<AppEnv>) =>
        c.json(errorBody('invalid_request', 'Name too long', c.var.requestId), 413),
    }),
    async (c) => {
      const userId = signedInUser(c)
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
        return aiFailure(c, result.outcome, FAILURE_MESSAGES)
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
