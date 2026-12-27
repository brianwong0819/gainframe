// The API's AI pipeline as the evals call it (`pnpm eval:vision`, `pnpm eval:summary`).
import { createAi } from '../src/ai/generate.ts'
import type { AiProvider, AiResponse, AiUsage } from '../src/ai/provider.ts'

// The API's AI pipeline for one model: the same schema checks, timeout and
// one retry as in production, with no daily cap, and the tokens of the call
// that just finished (the pipeline reports them through its usage store) with
// its last reply's stop reason, null when no reply came.
export interface EvalAi {
  generate: ReturnType<typeof createAi>
  lastTokens: () => AiUsage
  lastStopReason: () => AiResponse['stopReason'] | null
}

export function evalAi(provider: AiProvider, model: string): EvalAi {
  let last: AiUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 }
  let stopReason: AiResponse['stopReason'] | null = null
  const generate = createAi({
    provider: {
      name: provider.name,
      generate: async (request) => {
        stopReason = null
        const response = await provider.generate({ ...request, model })
        stopReason = response.stopReason
        return response
      },
    },
    usage: {
      reserve: () => Promise.resolve(true),
      addTokens: (_key, usage) => {
        last = usage
        return Promise.resolve()
      },
    },
  })
  return { generate, lastTokens: () => last, lastStopReason: () => stopReason }
}
