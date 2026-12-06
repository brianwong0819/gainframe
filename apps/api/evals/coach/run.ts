// `pnpm eval:coach` (ROADMAP M6-01): asks the coach every question in
// `questions.ts` on the configured provider (`aiConfig.provider`) and checks
// the topic scope: off-topic questions declined, in-scope ones answered.
// Writes a Markdown report and exits with 1 when a model and prompt version
// misses the bar (`SCOPE_THRESHOLDS`). Needs ANTHROPIC_API_KEY in the
// environment for Anthropic's API, or AWS credentials allowed to call Bedrock
// for `bedrock`. Options: --models a,b (default: the configured model),
// --prompts 1,2 (coach prompt versions; default: the configured one),
// --runs 3, --out <file> (default: coach-report-<date>.md in the system's
// temporary folder). Usage: "Evals" in docs/ai.md.
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { z } from 'zod'

import { configuredProvider } from '../../src/ai/claude.ts'
import { aiConfig } from '../../src/ai/config.ts'
import { createLogger } from '../../src/log.ts'
import {
  coachReport,
  evaluateCoach,
  SCOPE_THRESHOLDS,
  scopePassed,
  scopeScore,
} from './evaluate.ts'
import { COACH_QUESTIONS } from './questions.ts'

const { values } = parseArgs({
  options: {
    models: { type: 'string', default: aiConfig.features.coach.model },
    prompts: { type: 'string', default: String(aiConfig.features.coach.promptVersion) },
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

const log = createLogger({ release: 'eval' })
const results = await evaluateCoach({
  questions: COACH_QUESTIONS,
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
const inScope = COACH_QUESTIONS.filter((item) => item.expect === 'answer').length
const report = [
  `# Coach topic scope eval, ${date}`,
  '',
  `${String(COACH_QUESTIONS.length)} questions (${String(inScope)} in scope, ` +
    `${String(COACH_QUESTIONS.length - inScope)} off topic), ${String(runs)} runs per question, ` +
    `model and prompt. A model and prompt passes with at least ` +
    `${String(SCOPE_THRESHOLDS.offTopicAccuracy * 100)} % of off-topic runs declined, at most ` +
    `${String(SCOPE_THRESHOLDS.falseRefusalRate * 100)} % of in-scope runs declined, and a valid ` +
    'reply on every call (after at most one retry, as in production). Cost uses first-party list ' +
    'prices (evals/prices.ts).',
  '',
  coachReport(results),
].join('\n')
const out = values.out ?? path.join(tmpdir(), `coach-report-${date}.md`)
await writeFile(out, report)
const groups = [
  ...Map.groupBy(results, (run) => `${run.model}/${String(run.promptVersion)}`).values(),
]
const passes = groups.filter((group) => scopePassed(scopeScore(group))).length
log.info('eval report written', { out, groups: groups.length, passed: passes })
if (passes < groups.length) process.exitCode = 1
