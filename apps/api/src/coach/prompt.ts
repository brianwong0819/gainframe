import * as coachV1 from '../../prompts/coach/v1.ts'

const PROMPTS = { 1: coachV1 } as const

// A coach prompt version; the eval compares them (`pnpm eval:coach`).
export function coachPrompt(version: number) {
  if (version !== 1) throw new Error(`No coach prompt version ${String(version)}`)
  return PROMPTS[version]
}
