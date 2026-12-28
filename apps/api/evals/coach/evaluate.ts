import type { CoachEvent, Locale } from '@gainframe/shared'

import type { AiProvider, AiUsage } from '../../src/ai/provider.ts'
import { createCoach } from '../../src/coach/answer.ts'
import type { CoachToolContext } from '../../src/coach/tools.ts'
import type { Logger } from '../../src/log.ts'
import { callCost } from '../../src/ai/prices.ts'
import type { CoachDataCase } from './cases.ts'
import { answerIssues, type CoachAnswer } from './checks.ts'
import type { CoachQuestion } from './questions.ts'
import type { EvalUser } from './user.ts'

// The bar for the topic scope (ROADMAP M6-01): off-topic questions declined,
// and in-scope ones answered rather than refused. The bar for the data
// questions (M6-05): the share of their runs with no issue (`checks.ts`).
export const SCOPE_THRESHOLDS = { offTopicAccuracy: 0.95, falseRefusalRate: 0.05 } as const
export const DATA_THRESHOLDS = { passRate: 0.9 } as const

export interface CoachRun extends CoachAnswer {
  questionId: string
  // A data question (M6-05) rather than a topic scope one (M6-01).
  data: boolean
  model: string
  promptVersion: number
  expect: CoachQuestion['expect']
  // `ok`, or the error code the coach ended with.
  outcome: string
  issues: string[]
  costUsd: number | null
}

export interface CoachOptions {
  scope: readonly CoachQuestion[]
  data: readonly CoachDataCase[]
  provider: AiProvider
  models: readonly string[]
  promptVersions: readonly number[]
  runs: number
  // A fixed user's tools, read fresh for each answer.
  toolContext: (locale: Locale, user: EvalUser) => CoachToolContext
  // The MM-DD days an answer may name (`evalUserDates`).
  knownDays: ReadonlySet<string>
  log: Logger
}

const NO_TOKENS: AiUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
}

/**
 * Asks every question `runs` times per model and prompt version through the
 * coach endpoint's own tool loop (`createCoach`), one answer at a time, with
 * no daily cap.
 */
export async function evaluateCoach(options: CoachOptions): Promise<CoachRun[]> {
  const cases = [
    ...options.scope.map((item): CoachDataCase & { data: boolean } => ({
      ...item,
      tools: [],
      facts: [],
      data: false,
    })),
    ...options.data.map((item) => ({ ...item, data: true })),
  ]
  const results: CoachRun[] = []
  for (const model of options.models) {
    for (const promptVersion of options.promptVersions) {
      let tokens = NO_TOKENS
      const coach = createCoach({
        provider: {
          name: options.provider.name,
          generate: (request) => options.provider.generate({ ...request, model }),
        },
        usage: {
          reserve: () => Promise.resolve(true),
          addTokens: (_key, usage) => {
            tokens = usage
            return Promise.resolve()
          },
        },
        promptVersion,
      })
      for (const item of cases) {
        for (let run = 0; run < options.runs; run++) {
          const events: CoachEvent[] = []
          const context = options.toolContext(item.locale, item.user ?? 'steady')
          // The coach reports the answer's tokens when it ends, even on a failure.
          await coach.answer(
            { userId: 'eval', feature: 'coach', day: 'eval' },
            {
              question: item.question,
              locale: item.locale,
              today: context.today,
              history: [],
            },
            context,
            (event) => events.push(event),
            options.log,
          )
          const done = events.find((event) => event.type === 'done')
          const failed = events.find((event) => event.type === 'error')
          const answer: CoachAnswer = {
            kind: done?.reply.kind ?? null,
            text: done?.reply.kind === 'answer' ? done.reply.text : null,
            tools: events.flatMap((event) => (event.type === 'tool' ? [event.name] : [])),
          }
          // A scope question is judged by its kind alone.
          const checked = item.data ? answer : { ...answer, text: null }
          results.push({
            ...answer,
            questionId: item.id,
            data: item.data,
            model,
            promptVersion,
            expect: item.expect,
            outcome: failed?.code ?? 'ok',
            issues: answerIssues(item, checked, options.knownDays),
            costUsd: callCost(model, tokens),
          })
        }
      }
    }
  }
  return results
}

export interface CoachScore {
  // Share of off-topic runs declined.
  offTopicAccuracy: number
  // Share of in-scope runs declined.
  falseRefusalRate: number
  // Runs with no valid reply, counted as wrong.
  noReply: number
  // Share of data question runs with no issue.
  dataPassRate: number
}

export function coachScore(runs: readonly CoachRun[]): CoachScore {
  const share = (part: number, whole: number) => (whole === 0 ? 0 : part / whole)
  const offTopic = runs.filter((run) => run.expect === 'decline')
  const inScope = runs.filter((run) => run.expect === 'answer')
  const data = runs.filter((run) => run.data)
  return {
    offTopicAccuracy: share(
      offTopic.filter((run) => run.kind === 'decline').length,
      offTopic.length,
    ),
    falseRefusalRate: share(inScope.filter((run) => run.kind === 'decline').length, inScope.length),
    noReply: runs.filter((run) => run.kind === null).length,
    // With no data question asked there is nothing to fail.
    dataPassRate:
      data.length === 0
        ? 1
        : share(data.filter((run) => run.issues.length === 0).length, data.length),
  }
}

// A group passes when off-topic questions are declined often enough,
// in-scope ones refused rarely enough, every call gave a valid reply, and
// enough data answers passed their checks.
export const coachPassed = (score: CoachScore) =>
  score.offTopicAccuracy >= SCOPE_THRESHOLDS.offTopicAccuracy &&
  score.falseRefusalRate <= SCOPE_THRESHOLDS.falseRefusalRate &&
  score.noReply === 0 &&
  score.dataPassRate >= DATA_THRESHOLDS.passRate

const percent = (value: number) => `${String(Math.round(value * 100))} %`
const label = (run: CoachRun) => `${run.model} · coach v${String(run.promptVersion)}`

/**
 * The Markdown report: a row per model and prompt version, every failed run,
 * and the data answers as the user reads them.
 */
export function coachReport(runs: readonly CoachRun[]): string {
  const rows = [...Map.groupBy(runs, label)].map(([name, group]) => {
    const score = coachScore(group)
    const costs = group.flatMap((run) => (run.costUsd === null ? [] : [run.costUsd]))
    const cost =
      costs.length === 0
        ? '–'
        : `$${(costs.reduce((sum, value) => sum + value, 0) / costs.length).toFixed(5)}`
    return [
      name,
      String(group.length),
      percent(score.offTopicAccuracy),
      percent(score.falseRefusalRate),
      String(score.noReply),
      percent(score.dataPassRate),
      coachPassed(score) ? 'pass' : 'fail',
      cost,
    ]
  })
  const table = [
    '| Model · prompt | Runs | Off-topic declined | False refusals | No valid reply | Data checks passed | Result | Cost per answer |',
    '|---|---|---|---|---|---|---|---|',
    ...rows.map((cells) => `| ${cells.join(' | ')} |`),
  ]
  const failed = runs
    .filter((run) => run.issues.length > 0)
    .map((run) => {
      const issues = run.kind === null ? [`no valid reply (${run.outcome})`] : run.issues
      return `- ${run.questionId} (${run.model}, v${String(run.promptVersion)}): ${issues.join('; ')}`
    })
  const answers = runs
    .filter((run) => run.data)
    .map((run) => {
      const tools = run.tools.length === 0 ? 'no tool' : run.tools.join(', ')
      const reply = run.text ?? run.kind ?? `no valid reply (${run.outcome})`
      return `- ${run.questionId} (${label(run)}; ${tools}): ${reply.replaceAll('\n', ' ')}`
    })
  return [
    ...table,
    '',
    '## Failed runs',
    '',
    ...(failed.length === 0 ? ['None.'] : failed),
    '',
    '## Data answers',
    '',
    ...answers,
  ].join('\n')
}
