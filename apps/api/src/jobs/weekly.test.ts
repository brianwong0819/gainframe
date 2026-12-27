import { fillFacts, localDateSchema, type WeeklySnapshot } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { fakeProvider, reply } from '../ai/fake.ts'
import { createAi } from '../ai/generate.ts'
import { createLogger } from '../log.ts'
import { writeWeeklyReport } from './weekly.ts'

const snapshot: WeeklySnapshot = {
  weekStart: localDateSchema.parse('2026-11-23'),
  weekEnd: localDateSchema.parse('2026-11-29'),
  phase: 'bulk',
  zones: { chest: 'target', quads: 'low' },
  facts: {
    workouts: { value: 3, unit: 'workouts' },
    workouts_prev: { value: 2, unit: 'workouts' },
    trained_days: { value: 3, unit: 'days' },
    trained_days_protein_met: { value: 1, unit: 'days' },
    protein_target: { value: 120, unit: 'g' },
  },
}

const report = {
  zh: {
    summary:
      '完成 {workouts}，前一周是 {workouts_prev}；训练的 {trained_days} 里只有 {trained_days_protein_met} 蛋白达标。',
    next: '练完当天把蛋白吃到 {protein_target}。',
  },
  en: {
    summary:
      'You trained {workouts}, up from {workouts_prev}, but met protein on {trained_days_protein_met} of {trained_days} training days.',
    next: 'Eat {protein_target} of protein on each training day.',
  },
}

function setup(replies: string[]) {
  const provider = fakeProvider(replies.map((text) => reply(text)))
  const generate = createAi({
    provider,
    usage: { reserve: () => Promise.resolve(true), addTokens: () => Promise.resolve() },
  })
  const log = createLogger({ release: 'test', write: () => undefined })
  return { provider, generate, log }
}

describe('writeWeeklyReport', () => {
  it('sends the snapshot and returns text whose references fill in', async () => {
    const { provider, generate, log } = setup([JSON.stringify(report)])
    const result = await writeWeeklyReport(generate, { userId: 'user-a', log, snapshot })
    expect(result.ok).toBe(true)
    const text = provider.requests[0]?.messages[0]?.content[0]
    expect(text?.type === 'text' && text.text).toContain(
      '{workouts_prev} becomes "2 次训练" / "2 workouts"',
    )
    expect(text?.type === 'text' && text.text).toContain('chest: target, quads: low')
    if (!result.ok) return
    expect(fillFacts(result.value.en.next, snapshot.facts, 'en')).toBe(
      'Eat 120 g of protein on each training day.',
    )
    expect(fillFacts(result.value.zh.summary, snapshot.facts, 'zh')).toBe(
      '完成 3 次训练，前一周是 2 次训练；训练的 3 天 里只有 1 天 蛋白达标。',
    )
  })

  it('retries a reply that writes a number, and fails after a second one', async () => {
    const written = { ...report, en: { ...report.en, next: 'Eat 120 g of protein.' } }
    const { provider, generate, log } = setup([JSON.stringify(written), JSON.stringify(written)])
    const result = await writeWeeklyReport(generate, { userId: 'user-a', log, snapshot })
    expect(result).toEqual({ ok: false, outcome: 'invalid' })
    expect(provider.requests).toHaveLength(2)
  })
})
