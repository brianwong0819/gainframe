import { type WeeklyReport, weeklyReportReplySchema, type WeeklySnapshot } from '@gainframe/shared'

import * as weeklyV1 from '../../prompts/weekly/v1.ts'
import { aiConfig } from '../ai/config.ts'
import type { AiResult, createAi } from '../ai/generate.ts'
import type { Logger } from '../log.ts'

// The weekly report (M5-06): every Monday morning the weekly job computes
// each user's last week (`weeklySnapshot`), and for a member of the `ai`
// group asks the model to write it up.

const PROMPTS = { 1: weeklyV1 } as const

function prompt(version: number) {
  if (version !== 1) throw new Error(`No weekly prompt version ${String(version)}`)
  return PROMPTS[version]
}

/**
 * The model's report of a week, in both languages, with every number a
 * reference to a fact of `snapshot` that code fills in ("Prompts" in
 * docs/ai.md). `userId` comes from the `ai` group's member list that the job
 * reads, never from the model.
 */
export function writeWeeklyReport(
  generate: ReturnType<typeof createAi>,
  input: { userId: string; log: Logger; snapshot: WeeklySnapshot },
): Promise<AiResult<WeeklyReport>> {
  const { system, request } = prompt(aiConfig.features.weekly.promptVersion)
  return generate({
    feature: 'weekly',
    userId: input.userId,
    log: input.log,
    system: system(),
    content: [{ type: 'text', text: request(input.snapshot) }],
    schema: weeklyReportReplySchema(input.snapshot.facts),
  })
}
