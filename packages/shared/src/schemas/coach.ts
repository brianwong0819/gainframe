import { z } from 'zod'

import { apiErrorSchema } from '../api-error.ts'
import { localeSchema } from './notification.ts'
import { localDateSchema } from './row.ts'

// The coach's reply to one question (M6-01, docs/ai.md). A question outside
// training, nutrition and recovery gets a decline with no text of the
// model's own: the app shows a fixed line from its catalogs, so a decline
// always reads the same and the model cannot be talked into writing one.
export const coachReplySchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('answer'),
    // Plain text in the app's language.
    text: z.string().min(1).max(2000),
  }),
  z.strictObject({ kind: z.literal('decline') }),
])
export type CoachReply = z.infer<typeof coachReplySchema>

export const COACH_QUESTION_CHARS_MAX = 500
// The earlier answered turns the device sends with a question; the
// conversation itself stays on the device (M6-03).
export const COACH_HISTORY_TURNS_MAX = 3

const question = z.string().trim().min(1).max(COACH_QUESTION_CHARS_MAX)

// POST /api/coach: one question, the app's language and the user's day
// (which the data tools count back from), and the last answered turns.
export const coachRequestSchema = z.strictObject({
  question,
  locale: localeSchema,
  today: localDateSchema,
  history: z
    .array(z.strictObject({ question, answer: coachReplySchema.options[0].shape.text }))
    .max(COACH_HISTORY_TURNS_MAX),
})
export type CoachRequest = z.infer<typeof coachRequestSchema>

// The server-sent events of one answer, each as the `data` of an event named
// by its `type`. `tool`: the coach is reading the user's data with that tool.
// `text`: the next piece of the answer. `reset`: drop the text so far (the
// model went on to read more data). `done`: the whole checked reply, which
// replaces the pieces. `error`: the answer failed; the code is the one the
// API's error body would carry.
export const coachEventSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('tool'), name: z.string() }),
  z.strictObject({ type: z.literal('text'), text: z.string() }),
  z.strictObject({ type: z.literal('reset') }),
  z.strictObject({
    type: z.literal('done'),
    reply: coachReplySchema,
    model: z.string(),
    promptVersion: z.int().positive(),
  }),
  z.strictObject({
    type: z.literal('error'),
    code: apiErrorSchema.shape.error.shape.code,
  }),
])
export type CoachEvent = z.infer<typeof coachEventSchema>
