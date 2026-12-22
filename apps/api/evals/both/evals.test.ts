import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { type EvalName, runEvals } from './evals.ts'

let folder = ''
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'evals-test-'))
})
afterEach(() => rm(folder, { recursive: true }))

const outcomes = async (run: (name: EvalName, report: string) => Promise<number | null>) =>
  (await runEvals(folder, run)).map(({ name, outcome }) => [name, outcome])

describe('runEvals', () => {
  it('writes both reports to the folder', async () => {
    const reports: string[] = []
    const run = async (_name: EvalName, report: string) => {
      reports.push(path.relative(folder, report))
      await writeFile(report, '# Report')
      return 0
    }
    expect(await outcomes(run)).toEqual([
      ['summary', 'passed'],
      ['coach', 'passed'],
    ])
    expect(reports).toEqual(['summary-report.md', 'coach-report.md'])
  })

  it('goes on after an eval that misses its bar', async () => {
    const run = async (name: EvalName, report: string) => {
      await writeFile(report, '# Report')
      return name === 'summary' ? 1 : 0
    }
    expect(await outcomes(run)).toEqual([
      ['summary', 'failed'],
      ['coach', 'passed'],
    ])
  })

  it('goes on after an eval that ends without a report', async () => {
    const run = async (name: EvalName, report: string) => {
      if (name === 'summary') return null
      await writeFile(report, '# Report')
      return 0
    }
    expect(await outcomes(run)).toEqual([
      ['summary', 'crashed'],
      ['coach', 'passed'],
    ])
  })
})
