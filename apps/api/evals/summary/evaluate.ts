import {
  type Fact,
  fillFacts,
  type Locale,
  type WeeklyReport,
  weeklyReportReplySchema,
} from '@gainframe/shared'

import type { AiOutcome } from '../../src/ai/generate.ts'
import type { AiProvider } from '../../src/ai/provider.ts'
import { weeklyPrompt } from '../../src/jobs/weekly.ts'
import type { Logger } from '../../src/log.ts'
import { evalAi } from '../eval-ai.ts'
import { callCost } from '../../src/ai/prices.ts'
import type { SummaryCase } from './cases.ts'
import { reportIssues, sameFacts } from './checks.ts'

export interface SummaryRun {
  caseId: string
  model: string
  promptVersion: number
  outcome: AiOutcome
  // Empty on a pass; a failed call carries its outcome, its stop reason and
  // what the schema found wrong with its last reply.
  issues: string[]
  report: WeeklyReport | null
  // The last reply as the model wrote it, references included.
  reply: string
  sameFacts: boolean | null
  costUsd: number | null
  // Thinking included, over both attempts of a retried call.
  outputTokens: number
}

export interface SummaryOptions {
  cases: readonly SummaryCase[]
  provider: AiProvider
  models: readonly string[]
  promptVersions: readonly number[]
  runs: number
  log: Logger
}

/**
 * Writes the report of every case `runs` times per model and prompt version,
 * through the API's own pipeline (schema check and one retry), one call at a
 * time, and checks each reply.
 */
export async function evaluateSummary(options: SummaryOptions): Promise<SummaryRun[]> {
  const results: SummaryRun[] = []
  for (const model of options.models) {
    const ai = evalAi(options.provider, model)
    for (const promptVersion of options.promptVersions) {
      const prompt = weeklyPrompt(promptVersion)
      for (const item of options.cases) {
        for (let run = 0; run < options.runs; run++) {
          const schema = weeklyReportReplySchema(item.snapshot.facts)
          const result = await ai.generate({
            feature: 'weekly',
            userId: 'eval',
            log: options.log,
            system: prompt.system(item.snapshot),
            content: [{ type: 'text', text: prompt.request(item.snapshot) }],
            schema,
          })
          const report = result.ok ? result.value : null
          const tokens = ai.lastTokens()
          const reply = ai.lastReply()
          results.push({
            caseId: item.id,
            model,
            promptVersion,
            outcome: result.outcome,
            issues:
              report === null
                ? [
                    `no valid reply (${result.outcome}, stop reason ${reply?.stopReason ?? 'none'})`,
                    ...(reply?.stopReason === 'end_turn' ? replyIssues(schema, reply.text) : []),
                  ]
                : reportIssues(report, item.snapshot.facts, item.mentions, item),
            report,
            reply: reply?.text ?? '',
            sameFacts: report === null ? null : sameFacts(report),
            costUsd: callCost(model, tokens),
            outputTokens: tokens.outputTokens,
          })
        }
      }
    }
  }
  return results
}

// What the schema finds wrong with a reply, each with its path.
function replyIssues(schema: ReturnType<typeof weeklyReportReplySchema>, text: string): string[] {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return ['not JSON']
  }
  const { error } = schema.safeParse(json)
  return (error?.issues ?? []).map(({ path, message }) => `${path.join('.')}: ${message}`)
}

export const passed = (run: SummaryRun) => run.issues.length === 0

const share = (part: number, whole: number) =>
  whole === 0 ? '–' : `${String(Math.round((part / whole) * 100))} %`

function filled(report: WeeklyReport, facts: Readonly<Record<string, Fact>>, locale: Locale) {
  const text = `${report[locale].summary} ${report[locale].next}`
  return fillFacts(text, facts, locale) ?? text
}

/**
 * The Markdown report: a row per model and prompt version, every failure
 * with its issues, and each case's first written report as the user reads it.
 */
export function summaryReport(runs: readonly SummaryRun[], cases: readonly SummaryCase[]): string {
  const groups = Map.groupBy(runs, (run) => `${run.model} · weekly v${String(run.promptVersion)}`)
  const rows = [...groups].map(([label, group]) => {
    const costs = group.flatMap((run) => (run.costUsd === null ? [] : [run.costUsd]))
    const cost =
      costs.length === 0
        ? '–'
        : `$${(costs.reduce((sum, value) => sum + value, 0) / costs.length).toFixed(4)}`
    const written = group.filter((run) => run.sameFacts !== null)
    return [
      label,
      String(group.length),
      share(group.filter(passed).length, group.length),
      share(group.filter((run) => run.outcome === 'ok').length, group.length),
      share(written.filter((run) => run.sameFacts === true).length, written.length),
      cost,
      String(Math.max(...group.map((run) => run.outputTokens))),
    ]
  })
  const table = [
    '| Model · prompt | Runs | Pass | Valid first try | Same facts zh/en | Cost per call | Most output tokens |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((cells) => `| ${cells.join(' | ')} |`),
  ]
  const failures = runs
    .filter((run) => !passed(run))
    .map(
      (run) =>
        `- ${run.caseId} (${run.model}, v${String(run.promptVersion)}): ${run.issues.join('; ')}` +
        (run.reply === '' ? '' : `\n  \`${run.reply.replaceAll('\n', ' ')}\``),
    )
  const samples = cases.flatMap((item) => {
    const run = runs.find((candidate) => candidate.caseId === item.id && candidate.report !== null)
    if (run?.report == null) return []
    return [
      `### ${item.id} (${run.model}, v${String(run.promptVersion)})`,
      '',
      `- zh: ${filled(run.report, item.snapshot.facts, 'zh')}`,
      `- en: ${filled(run.report, item.snapshot.facts, 'en')}`,
      '',
    ]
  })
  return [
    ...table,
    '',
    '## Failures',
    '',
    ...(failures.length === 0 ? ['None.'] : failures),
    '',
    '## Reports as the user reads them',
    '',
    ...samples,
  ].join('\n')
}
