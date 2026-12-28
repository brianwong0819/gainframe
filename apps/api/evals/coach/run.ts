// `pnpm eval:coach` (ROADMAP M6-01, M6-05): asks the coach every topic scope
// question in `questions.ts` and every data question in `cases.ts` through
// the endpoint's own tool loop, on the configured provider
// (`aiConfig.provider`), with the data tools reading the fixed users of
// `user.ts`. Checks the topic scope (off-topic questions declined, in-scope
// ones answered) and each data answer (the right tool, the expected figures,
// no made-up day). Writes a Markdown report and exits with 1 when a model and
// prompt version misses the bar (`SCOPE_THRESHOLDS`, `DATA_THRESHOLDS`).
// Needs the local Postgres (`pnpm db:up`; the fixed users are written there,
// and any other database is refused) and ANTHROPIC_API_KEY for Anthropic's
// API, or AWS credentials allowed to call Bedrock for `bedrock`. Options:
// --models a,b (default: the configured model), --prompts 1,2 (coach prompt
// versions; default: the configured one), --runs 3, --out <file> (default:
// coach-report-<date>.md in the system's temporary folder). Usage: "Evals" in
// docs/ai.md.
import { writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { z } from 'zod'

import { configuredProvider } from '../../src/ai/claude.ts'
import { aiConfig } from '../../src/ai/config.ts'
import { coachToolContext } from '../../src/coach/tools.ts'
import { createDatabase, createPool } from '../../src/db/client.ts'
import { parseDatabaseUrl } from '../../src/env.ts'
import { createLogger } from '../../src/log.ts'
import { COACH_DATA_CASES } from './cases.ts'
import {
  coachPassed,
  coachReport,
  coachScore,
  DATA_THRESHOLDS,
  evaluateCoach,
  SCOPE_THRESHOLDS,
} from './evaluate.ts'
import { COACH_QUESTIONS } from './questions.ts'
import {
  EVAL_TODAY,
  EVAL_USERS,
  evalUserDates,
  evalUserId,
  isLocalDatabase,
  seedEvalUser,
} from './user.ts'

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
const databaseUrl = parseDatabaseUrl(process.env)
if (!isLocalDatabase(databaseUrl)) {
  throw new Error('eval:coach writes its fixed users to the local database only (pnpm db:up)')
}
const pool = createPool(databaseUrl, log)
const db = createDatabase(pool)
for (const user of EVAL_USERS) await seedEvalUser(db, user)
const results = await evaluateCoach({
  scope: COACH_QUESTIONS,
  data: COACH_DATA_CASES,
  provider: configuredProvider({
    provider: aiConfig.provider,
    region: aiConfig.region,
    anthropicApiKey: z.string().min(1).optional().parse(process.env.ANTHROPIC_API_KEY),
  }),
  models: list(values.models),
  promptVersions: list(values.prompts).map(Number),
  runs,
  toolContext: (locale, user) =>
    coachToolContext({ db, userId: evalUserId(user), today: EVAL_TODAY, locale }),
  knownDays: new Set([...evalUserDates()].map((day) => day.slice(5))),
  log,
}).finally(() => pool.end())

const date = new Date().toISOString().slice(0, 10)
const inScope = COACH_QUESTIONS.filter((item) => item.expect === 'answer').length
const report = [
  `# Coach eval, ${date}`,
  '',
  `${String(COACH_QUESTIONS.length)} topic scope questions (${String(inScope)} in scope, ` +
    `${String(COACH_QUESTIONS.length - inScope)} off topic) and ` +
    `${String(COACH_DATA_CASES.length)} questions about the fixed users' data, ` +
    `${String(runs)} runs per question, model and prompt, through the coach's tool loop. ` +
    `A model and prompt passes with at least ${String(SCOPE_THRESHOLDS.offTopicAccuracy * 100)} % ` +
    `of off-topic runs declined, at most ${String(SCOPE_THRESHOLDS.falseRefusalRate * 100)} % of ` +
    'in-scope runs declined, a valid reply on every answer (no retry, as in production) and at ' +
    `least ${String(DATA_THRESHOLDS.passRate * 100)} % of data runs passing their checks (the ` +
    'expected tool called, the expected figures quoted, no day outside the logs). Cost uses ' +
    'first-party list prices (src/ai/prices.ts) and covers every call of an answer.',
  '',
  coachReport(results),
].join('\n')
const out = values.out ?? path.join(tmpdir(), `coach-report-${date}.md`)
await writeFile(out, report)
const groups = [
  ...Map.groupBy(results, (run) => `${run.model}/${String(run.promptVersion)}`).values(),
]
const passes = groups.filter((group) => coachPassed(coachScore(group))).length
log.info('eval report written', { out, groups: groups.length, passed: passes })
if (passes < groups.length) process.exitCode = 1
