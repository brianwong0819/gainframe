import { access } from 'node:fs/promises'
import path from 'node:path'

export const EVALS = ['summary', 'coach'] as const
export type EvalName = (typeof EVALS)[number]

export interface EvalResult {
  name: EvalName
  // `failed`: the report is written and its bar was missed. `crashed`: no report.
  outcome: 'passed' | 'failed' | 'crashed'
  report: string
}

// Runs each eval in turn, whatever the one before it did. `run` starts one,
// writing its report to the given file, and resolves with its exit code. The
// folder is new for each run, so a report in it is never an earlier one.
export async function runEvals(
  folder: string,
  run: (name: EvalName, report: string) => Promise<number | null>,
): Promise<EvalResult[]> {
  const results: EvalResult[] = []
  for (const name of EVALS) {
    const report = path.join(folder, `${name}-report.md`)
    const exitCode = await run(name, report)
    const written = await access(report).then(
      () => true,
      () => false,
    )
    results.push({
      name,
      outcome: !written ? 'crashed' : exitCode === 0 ? 'passed' : 'failed',
      report,
    })
  }
  return results
}
