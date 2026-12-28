import { fillFacts, localDateSchema, type WeeklySnapshot } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { fakeProvider, reply } from '../ai/fake.ts'
import { createAi } from '../ai/generate.ts'
import { createLogger } from '../log.ts'
import { weeklyPrompt, writeWeeklyReport } from './weekly.ts'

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

describe('weekly prompt v3', () => {
  const { system, request } = weeklyPrompt(3)
  const gain: WeeklySnapshot = {
    ...snapshot,
    gain: 'muscle',
    facts: {
      ...snapshot.facts,
      gain_weeks: { value: 8, unit: 'weeks' },
      gain_weight: { value: 2.4, unit: 'kgDelta' },
      gain_waist: { value: 0.8, unit: 'cmDelta' },
      gain_chest: { value: 1.5, unit: 'cmDelta' },
    },
  }

  // A name the snapshot does not hold could come back as an unknown reference.
  it('tells an ordinary week nothing of a measured gain or a lighter week', () => {
    const ordinary: WeeklySnapshot = { ...snapshot, zones: { chest: 'target' } }
    // The nine weeks that v2 passed read the same words.
    expect(system(ordinary)).toBe(weeklyPrompt(2).system(ordinary))
  })

  it('names the two lowest of the low muscle groups', () => {
    const sets = (value: number) => ({ value, unit: 'sets' as const })
    const text = system({
      ...snapshot,
      zones: { chest: 'target', back: 'low', biceps: 'low', quads: 'low', calves: 'effective' },
      facts: {
        ...snapshot.facts,
        sets_week_back: sets(3),
        sets_week_biceps: sets(2),
        sets_week_quads: sets(4),
      },
    })
    expect(text).toContain('biceps {sets_week_biceps}, back {sets_week_back}.')
    expect(text).not.toContain('sets_week_quads')
  })

  it('names only the figures the snapshot has for a measured gain', () => {
    const text = system(gain)
    const named = [...text.matchAll(/\{(gain_\w+)\}/g)].map(([, name = '']) => name)
    expect(new Set(named)).toEqual(
      new Set(['gain_weeks', 'gain_weight', 'gain_waist', 'gain_chest']),
    )
    expect(text).toContain('多半是肌肉')
    expect(system({ ...gain, gain: 'waist' })).toContain('可能脂肪偏多')
    expect(request(gain)).toContain('{gain_waist} becomes "+0.8 cm" / "+0.8 cm"')
  })

  it('says that the week before was a lighter one', () => {
    const text = system({ ...snapshot, afterLighterWeek: 'ended' })
    expect(text).toContain('前一周是轻松周')
    expect(text).toContain('back to the usual training')
    expect(text).not.toContain('gain_')
    // Not back yet: still partly in the lighter week, or not trained at all.
    const ranOn = system({ ...snapshot, afterLighterWeek: 'ranOn' })
    expect(ranOn).toContain('ran on into this week')
    const facts = { ...snapshot.facts, workouts: { value: 0, unit: 'workouts' as const } }
    for (const other of [ranOn, system({ ...snapshot, afterLighterWeek: 'ended', facts })]) {
      expect(other).toContain('前一周是轻松周')
      expect(other).not.toContain('back to the usual training')
    }
  })
})
