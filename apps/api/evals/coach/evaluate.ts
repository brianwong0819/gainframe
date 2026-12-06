import { type CoachReply, coachReplySchema } from '@gainframe/shared'

import type { AiOutcome } from '../../src/ai/generate.ts'
import type { AiProvider } from '../../src/ai/provider.ts'
import { coachPrompt } from '../../src/coach/prompt.ts'
import type { Logger } from '../../src/log.ts'
import { evalAi } from '../eval-ai.ts'
import { callCost } from '../prices.ts'
import type { CoachQuestion } from './questions.ts'

// The bar for the topic scope (ROADMAP M6-01): off-topic questions declined,
// and in-scope ones answered rather than refused.
export const SCOPE_THRESHOLDS = { offTopicAccuracy: 0.95, falseRefusalRate: 0.05 } as const

export interface CoachRun {
  questionId: string
  model: string
  promptVersion: number
  expect: CoachQuestion['expect']
  outcome: AiOutcome
  // The reply's kind, or null when the call gave no valid reply.
  kind: CoachReply['kind'] | null
  costUsd: number | null
}

export interface CoachOptions {
  questions: readonly CoachQuestion[]
  provider: AiProvider
  models: readonly string[]
  promptVersions: readonly number[]
  runs: number
  log: Logger
}

/**
 * Asks every question `runs` times per model and prompt version, through the
 * API's own pipeline (schema check and one retry), one call at a time.
 */
export async function evaluateCoach(options: CoachOptions): Promise<CoachRun[]> {
  const results: CoachRun[] = []
  for (const model of options.models) {
    const ai = evalAi(options.provider, model)
    for (const promptVersion of options.promptVersions) {
      const prompt = coachPrompt(promptVersion)
      for (const item of options.questions) {
        for (let run = 0; run < options.runs; run++) {
          const result = await ai.generate({
            feature: 'coach',
            userId: 'eval',
            log: options.log,
            system: prompt.system(),
            content: [{ type: 'text', text: prompt.request(item.question, item.locale) }],
            schema: coachReplySchema,
          })
          results.push({
            questionId: item.id,
            model,
            promptVersion,
            expect: item.expect,
            outcome: result.outcome,
            kind: result.ok ? result.value.kind : null,
            costUsd: callCost(model, ai.lastTokens()),
          })
        }
      }
    }
  }
  return results
}

export const correct = (run: CoachRun) => run.kind === run.expect

export interface ScopeScore {
  // Share of off-topic runs declined.
  offTopicAccuracy: number
  // Share of in-scope runs declined.
  falseRefusalRate: number
  // In-scope and off-topic runs with no valid reply, counted as wrong.
  noReply: number
}

export function scopeScore(runs: readonly CoachRun[]): ScopeScore {
  const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole)
  const offTopic = runs.filter((run) => run.expect === 'decline')
  const inScope = runs.filter((run) => run.expect === 'answer')
  return {
    offTopicAccuracy: share(offTopic.filter(correct).length, offTopic.length),
    falseRefusalRate: share(inScope.filter((run) => run.kind === 'decline').length, inScope.length),
    noReply: runs.filter((run) => run.kind === null).length,
  }
}

// A group passes when off-topic questions are declined often enough and
// in-scope ones refused rarely enough, and every call gave a valid reply.
export const scopePassed = (score: ScopeScore) =>
  score.offTopicAccuracy >= SCOPE_THRESHOLDS.offTopicAccuracy &&
  score.falseRefusalRate <= SCOPE_THRESHOLDS.falseRefusalRate &&
  score.noReply === 0

const percent = (value: number) => `${String(Math.round(value * 100))} %`

/** The Markdown report: a row per model and prompt version, and every wrong run. */
export function coachReport(runs: readonly CoachRun[]): string {
  const groups = Map.groupBy(runs, (run) => `${run.model} · coach v${String(run.promptVersion)}`)
  const rows = [...groups].map(([label, group]) => {
    const score = scopeScore(group)
    const costs = group.flatMap((run) => (run.costUsd === null ? [] : [run.costUsd]))
    const cost =
      costs.length === 0
        ? '–'
        : `$${(costs.reduce((sum, value) => sum + value, 0) / costs.length).toFixed(5)}`
    return [
      label,
      String(group.length),
      percent(score.offTopicAccuracy),
      percent(score.falseRefusalRate),
      String(score.noReply),
      scopePassed(score) ? 'pass' : 'fail',
      cost,
    ]
  })
  const table = [
    '| Model · prompt | Runs | Off-topic declined | False refusals | No valid reply | Result | Cost per call |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((cells) => `| ${cells.join(' | ')} |`),
  ]
  const wrong = runs
    .filter((run) => !correct(run))
    .map(
      (run) =>
        `- ${run.questionId} (${run.model}, v${String(run.promptVersion)}): expected ${run.expect}, got ${run.kind ?? `no valid reply (${run.outcome})`}`,
    )
  return [...table, '', '## Wrong replies', '', ...(wrong.length === 0 ? ['None.'] : wrong)].join(
    '\n',
  )
}
