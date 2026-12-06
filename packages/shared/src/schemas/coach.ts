import { z } from 'zod'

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
