import { describe, expect, it } from 'vitest'

import { aiConfig } from './config.ts'
import { callCost } from './prices.ts'

const tokens = {
  inputTokens: 1_000_000,
  outputTokens: 1_000_000,
  cacheReadTokens: 1_000_000,
  cacheWriteTokens: 1_000_000,
}

describe('callCost', () => {
  it('prices cached input apart from other input', () => {
    // 0.1 input + 0.01 cache read + 0.125 cache write + 0.5 output
    expect(callCost('claude-haiku-5-5', tokens)).toBeCloseTo(0.735)
  })

  it('knows every model the app calls, so that no call counts as free', () => {
    for (const { model } of Object.values(aiConfig.features)) {
      expect(callCost(model, tokens), model).toBeGreaterThan(0)
    }
  })
})
