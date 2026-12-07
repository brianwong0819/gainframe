import * as coachV2 from '../../prompts/coach/v2.ts'

const PROMPTS = { 2: coachV2 } as const

// A coach prompt version; the eval compares them (`pnpm eval:coach`).
// Version 1 (M6-01) was never served and was replaced by version 2 (M6-03).
export function coachPrompt(version: number) {
  if (version !== 2) throw new Error(`No coach prompt version ${String(version)}`)
  return PROMPTS[version]
}
