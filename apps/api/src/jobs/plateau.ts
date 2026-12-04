import {
  type PlateauAnalysis,
  plateauAnalysisReplySchema,
  type PlateauSnapshot,
} from '@gainframe/shared'

import * as plateauV1 from '../../prompts/plateau/v1.ts'
import { aiConfig } from '../ai/config.ts'
import type { AiResult, createAi } from '../ai/generate.ts'
import type { Logger } from '../log.ts'

const PROMPTS = { 1: plateauV1 } as const

function prompt(version: number) {
  if (version !== 1) throw new Error(`No plateau prompt version ${String(version)}`)
  return PROMPTS[version]
}

/**
 * The model's explanation of a plateau (M5-05): why the lift stalled and the
 * next step, in both languages, with every number a reference to a fact of
 * `snapshot` that code fills in ("Prompts" in docs/ai.md). `userId` comes
 * from the verified token that started the job, never from the model.
 */
export function analyzePlateau(
  generate: ReturnType<typeof createAi>,
  input: { userId: string; log: Logger; snapshot: PlateauSnapshot; exerciseName: string },
): Promise<AiResult<PlateauAnalysis>> {
  const { system, request } = prompt(aiConfig.features.plateau.promptVersion)
  return generate({
    feature: 'plateau',
    userId: input.userId,
    log: input.log,
    system: system(),
    content: [{ type: 'text', text: request(input.snapshot, input.exerciseName) }],
    schema: plateauAnalysisReplySchema(input.snapshot.facts),
  })
}
