import { z } from 'zod'

import { instantSchema } from './schemas/row.ts'

// Members of this Cognito group may use the AI features; everyone else keeps
// every other feature ("Who can use AI" in docs/ai.md). The API asks the user
// pool on each AI request; the web app shows what `GET /api/ai-access` answered.
export const AI_GROUP = 'ai'

export function groupsAllowAi(groups: readonly string[]): boolean {
  return groups.includes(AI_GROUP)
}

// Whether the signed-in user may use AI, and where their request for it stands
// (M6-08). A request never grants access: only the owner does, on the admin page.
export const aiAccessSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('allowed') }),
  z.object({ state: z.literal('none') }),
  z.object({ state: z.literal('requested'), requestedAt: instantSchema }),
  // The user may ask again from `askAgainAt`.
  z.object({ state: z.literal('declined'), askAgainAt: instantSchema }),
])
export type AiAccess = z.infer<typeof aiAccessSchema>
