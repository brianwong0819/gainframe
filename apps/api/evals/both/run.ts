// `pnpm eval:both --out <folder>` (ROADMAP M7-15): the weekly report eval and
// the coach eval in one command. Checks what they need first
// (`prerequisites.ts`) and stops before any paid call when something is
// missing; then brings the local database's schema up to date and runs
// `pnpm eval:summary` and `pnpm eval:coach` in turn, each with its default
// options. Both reports go to a new folder named by the time, in --out
// (default: the system's temporary folder). Exits with 1 when something is
// missing or an eval does not pass. The key is read from the environment by
// the evals and is never printed. Usage: "Evals" in docs/ai.md.
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import pg from 'pg'

import { runMigrations } from '../../src/db/migrate.ts'
import { parseDatabaseUrl } from '../../src/env.ts'
import { createLogger, errorFields } from '../../src/log.ts'
import { type EvalName, runEvals } from './evals.ts'
import { missingPrerequisites } from './prerequisites.ts'

const PROBE_TIMEOUT_MS = 10_000

const { values } = parseArgs({ options: { out: { type: 'string', default: tmpdir() } } })
const log = createLogger({ release: 'eval' })

function dockerRuns(): Promise<boolean> {
  // Asks for the server's version, which fails while only the client is there.
  return new Promise((resolve) => {
    execFile(
      'docker',
      ['version', '--format', '{{.Server.Version}}'],
      { timeout: PROBE_TIMEOUT_MS },
      (error) => {
        resolve(error === null)
      },
    )
  })
}

async function databaseAnswers(url: string): Promise<boolean> {
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: PROBE_TIMEOUT_MS,
  })
  try {
    await client.connect()
    await client.end()
    return true
  } catch {
    return false
  }
}

async function runEval(name: EvalName, report: string): Promise<number | null> {
  log.info('eval started', { name })
  const script = fileURLToPath(new URL(`../${name}/run.ts`, import.meta.url))
  const child = spawn(process.execPath, [script, '--out', report], { stdio: 'inherit' })
  await once(child, 'exit')
  return child.exitCode
}

const missing = await missingPrerequisites({
  nodeVersion: process.versions.node,
  nodeWanted: (await readFile(new URL('../../../../.nvmrc', import.meta.url), 'utf8')).trim(),
  env: process.env,
  dockerRuns,
  databaseAnswers,
})
for (const { what, fix } of missing) log.error('missing', { what, fix })

if (missing.length > 0) {
  process.exitCode = 1
} else {
  try {
    await runMigrations(parseDatabaseUrl(process.env))
    const time = new Date().toISOString().slice(0, 16).replace(/\D/g, '-')
    const folder = path.resolve(values.out, `evals-${time}`)
    await mkdir(folder, { recursive: true })
    const results = await runEvals(folder, runEval)
    for (const { name, outcome, report } of results) {
      log.info('eval finished', { name, outcome, report: outcome === 'crashed' ? null : report })
    }
    log.info('reports folder', { folder })
    if (results.some(({ outcome }) => outcome !== 'passed')) process.exitCode = 1
  } catch (error) {
    log.error('evals could not start', errorFields(error))
    process.exitCode = 1
  }
}
