import {
  BUILT_IN_EXERCISES,
  fillFacts,
  localDateSchema,
  type PlateauSnapshot,
} from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { fakeProvider, reply } from '../ai/fake.ts'
import { createAi } from '../ai/generate.ts'
import { createLogger } from '../log.ts'
import { analyzePlateau } from './plateau.ts'

const snapshot: PlateauSnapshot = {
  exerciseId: BUILT_IN_EXERCISES[0]?.id ?? '',
  bestDate: localDateSchema.parse('2026-11-04'),
  measure: 'e1rm',
  advice: 'moreSets',
  adviceReason: null,
  muscle: 'chest',
  zones: { chest: 'low' },
  phase: 'bulk',
  facts: {
    weeks_flat: { value: 4, unit: 'weeks' },
    sets_week_chest: { value: 3.5, unit: 'sets' },
    add_sets: { value: 2, unit: 'sets' },
    zone_target_min: { value: 10, unit: 'sets' },
  },
}

const analysis = {
  zh: {
    why: '停了 {weeks_flat}，胸每周只有 {sets_week_chest}，低于 {zone_target_min}。',
    next: '每周加 {add_sets}。',
  },
  en: {
    why: 'Flat for {weeks_flat} on {sets_week_chest} of chest a week, under {zone_target_min}.',
    next: 'Add {add_sets} a week.',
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

describe('analyzePlateau', () => {
  it('sends the snapshot and returns text whose references fill in', async () => {
    const { provider, generate, log } = setup([JSON.stringify(analysis)])
    const result = await analyzePlateau(generate, {
      userId: 'user-a',
      log,
      snapshot,
      exerciseName: 'Barbell bench press',
    })
    expect(result.ok).toBe(true)
    const text = provider.requests[0]?.messages[0]?.content[0]
    expect(text?.type === 'text' && text.text).toContain('sets_week_chest: 3.5 sets')
    expect(text?.type === 'text' && text.text).toContain('Exercise: Barbell bench press')
    if (!result.ok) return
    expect(fillFacts(result.value.zh.why, snapshot.facts, 'zh')).toBe(
      '停了 4 周，胸每周只有 3.5 组，低于 10 组。',
    )
  })

  it('retries a reply that writes a number, and fails after a second one', async () => {
    const written = { ...analysis, en: { ...analysis.en, next: 'Add 2 sets a week.' } }
    const { provider, generate, log } = setup([JSON.stringify(written), JSON.stringify(written)])
    const result = await analyzePlateau(generate, {
      userId: 'user-a',
      log,
      snapshot,
      exerciseName: 'Barbell bench press',
    })
    expect(result).toEqual({ ok: false, outcome: 'invalid' })
    expect(provider.requests).toHaveLength(2)
  })
})
