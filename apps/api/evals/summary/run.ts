// `pnpm eval:summary` (ROADMAP M5-07): writes the weekly report of each fixed
// snapshot in `cases.ts` on the configured provider (`aiConfig.provider`)
// and checks every reply: each reference resolves to a fact, no number stands
// outside one, and the text names its week's main point (`checks.ts`). Writes
// a Markdown report and exits with 1 when any run fails. Needs
// ANTHROPIC_API_KEY in the environment for Anthropic's API, or AWS credentials
// allowed to call Bedrock for `bedrock`. Options: --models a,b (default: the
// served model), --prompts 1,2 (weekly prompt versions; default: the served
// one), --cases a,b (default: all), --runs 3, --out <file> (default:
// summary-report-<date>.md in the system's temporary folder). Usage: "Evals" in docs/ai.md.
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { z } from 'zod'

import { configuredProvider } from '../../src/ai/claude.ts'
import { aiConfig } from '../../src/ai/config.ts'
import { createLogger } from '../../src/log.ts'
import { SUMMARY_CASES } from './cases.ts'
import { evaluateSummary, passed, summaryReport } from './evaluate.ts'

const { values } = parseArgs({
  options: {
    models: { type: 'string', default: aiConfig.features.weekly.model },
    prompts: { type: 'string', default: String(aiConfig.features.weekly.promptVersion) },
    cases: { type: 'string', default: '' },
    runs: { type: 'string', default: '3' },
    out: { type: 'string' },
  },
})

const runs = Number(values.runs)
if (!Number.isInteger(runs) || runs < 1) throw new Error('--runs is a whole number from 1')
const list = (text: string) =>
  text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')

const wanted = list(values.cases)
const unknown = wanted.filter((id) => !SUMMARY_CASES.some((item) => item.id === id))
if (unknown.length > 0) throw new Error(`No case named ${unknown.join(', ')}`)
const cases = SUMMARY_CASES.filter(({ id }) => wanted.length === 0 || wanted.includes(id))

const log = createLogger({ release: 'eval' })
const results = await evaluateSummary({
  cases,
  provider: configuredProvider({
    provider: aiConfig.provider,
    region: aiConfig.region,
    anthropicApiKey: z.string().min(1).optional().parse(process.env.ANTHROPIC_API_KEY),
  }),
  models: list(values.models),
  promptVersions: list(values.prompts).map(Number),
  runs,
  log,
})

const date = new Date().toISOString().slice(0, 10)
const report = [
  `# Weekly report eval, ${date}`,
  '',
  `${String(cases.length)} fixed weeks, ${String(runs)} runs per case, model and prompt. ` +
    'A run passes when its reply is valid (after at most one retry, as in production) and ' +
    'evals/summary/checks.ts finds nothing. Cost uses first-party list prices (src/ai/prices.ts). ' +
    `Output tokens include thinking; one attempt may write ${String(aiConfig.features.weekly.maxTokens)}.`,
  '',
  summaryReport(results, cases),
].join('\n')
const out = values.out ?? path.join(tmpdir(), `summary-report-${date}.md`)
await writeFile(out, report)
const passes = results.filter(passed).length
log.info('eval report written', { out, runs: results.length, passed: passes })
if (passes < results.length) process.exitCode = 1
