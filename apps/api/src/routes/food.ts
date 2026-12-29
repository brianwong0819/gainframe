import {
  FOOD_ESTIMATE_BODY_BYTES_MAX,
  foodEstimateRequestSchema,
  type FoodEstimateResponse,
  resolveEstimate,
  textEstimateRequestSchema,
  type TextEstimateResponse,
} from '@gainframe/shared'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'

import type { createAi } from '../ai/generate.ts'
import type { IsAiMember } from '../ai/members.ts'
import { type AppEnv, signedInUser } from '../context.ts'
import type { Database } from '../db/client.ts'
import { errorBody } from '../error-body.ts'
import {
  estimateReplySchema,
  recentCorrections,
  TEXT_MEAL_SYSTEM,
  textMealReplyCheckedSchema,
  textMealReplyToTable,
  textMealRequest,
  userEntries,
  VISION_SYSTEM,
  visionReplyToTable,
  visionRequest,
} from '../food/estimate.ts'
import { aiFailure, type AiFailureMessages, requireAi } from './ai-responses.ts'

// The confirm screen (M3-06) shows a state for each failure; every one keeps
// the photo and offers manual entry.
const FAILURE_MESSAGES: AiFailureMessages = {
  capped: 'Daily estimate limit reached',
  refused: 'The model declined this photo',
  timeout: 'The estimate took too long',
  invalid: 'The estimate was not usable',
  provider_error: 'The model could not be reached',
}

// A description, its answers and the JSON around them stay far below this.
const TEXT_ESTIMATE_BODY_BYTES_MAX = 4096

// POST /api/food/estimate (M3-05): the foods in a meal photo, with grams from
// the model and protein and energy from the bundled food table, with the
// user's own edits of its entries applied. The user comes
// from the token, never from the body; the photo is not stored or logged.
export function foodRoutes(
  db: Database,
  generate: ReturnType<typeof createAi>,
  isAiMember: IsAiMember,
) {
  return new Hono<AppEnv>()
    .use(requireAi(isAiMember))
    .post(
      '/estimate',
      bodyLimit({
        maxSize: FOOD_ESTIMATE_BODY_BYTES_MAX,
        onError: (c: Context<AppEnv>) =>
          c.json(errorBody('invalid_request', 'Photo too large', c.var.requestId), 413),
      }),
      async (c) => {
        const userId = signedInUser(c)
        const body = foodEstimateRequestSchema.safeParse(await c.req.json().catch(() => undefined))
        if (!body.success) {
          return c.json(errorBody('invalid_request', 'Invalid photo', c.var.requestId), 400)
        }
        const [corrections, entries] = await Promise.all([
          recentCorrections(db, userId),
          userEntries(db, userId),
        ])
        const result = await generate({
          feature: 'vision',
          userId,
          log: c.var.log,
          system: VISION_SYSTEM,
          content: [
            { type: 'image', mediaType: body.data.photo.type, data: body.data.photo.base64 },
            { type: 'text', text: visionRequest(corrections) },
          ],
          schema: estimateReplySchema,
        })
        if (!result.ok) {
          return aiFailure(c, result.outcome, FAILURE_MESSAGES)
        }
        const reply = visionReplyToTable(result.value)
        const response: FoodEstimateResponse = {
          dishName: reply.dishName,
          photoIssue: reply.photoIssue,
          items: resolveEstimate(reply, entries),
          model: result.model,
          promptVersion: result.promptVersion,
        }
        return c.json(response)
      },
    )
    .post(
      // POST /api/food/estimate-text (M3-10): the same for a meal described in a
      // sentence, with up to two questions the user may answer or skip.
      '/estimate-text',
      bodyLimit({
        maxSize: TEXT_ESTIMATE_BODY_BYTES_MAX,
        onError: (c: Context<AppEnv>) =>
          c.json(errorBody('invalid_request', 'Description too long', c.var.requestId), 413),
      }),
      async (c) => {
        const userId = signedInUser(c)
        const body = textEstimateRequestSchema.safeParse(await c.req.json().catch(() => undefined))
        if (!body.success) {
          return c.json(errorBody('invalid_request', 'Invalid description', c.var.requestId), 400)
        }
        const [corrections, entries] = await Promise.all([
          recentCorrections(db, userId),
          userEntries(db, userId),
        ])
        const result = await generate({
          feature: 'textMeal',
          userId,
          log: c.var.log,
          system: TEXT_MEAL_SYSTEM,
          content: [{ type: 'text', text: textMealRequest(body.data, corrections) }],
          schema: textMealReplyCheckedSchema,
        })
        if (!result.ok) {
          return aiFailure(c, result.outcome, FAILURE_MESSAGES)
        }
        const reply = textMealReplyToTable(result.value)
        const response: TextEstimateResponse = {
          dishName: reply.dishName,
          // Questions are asked once: after answers, the estimate is final.
          questions: body.data.answers.length > 0 ? [] : reply.questions,
          assumptions: reply.assumptions,
          items: resolveEstimate(reply, entries),
          model: result.model,
          promptVersion: result.promptVersion,
        }
        return c.json(response)
      },
    )
}
