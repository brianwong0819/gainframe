import { describe, expect, it } from 'vitest'

import { COACH_TOOLS } from '../../src/coach/toolbox.ts'
import { COACH_DATA_CASES } from './cases.ts'
import { COACH_QUESTIONS } from './questions.ts'

describe('COACH_QUESTIONS', () => {
  it('holds at least 50 questions with unique ids, in scope and off topic', () => {
    expect(COACH_QUESTIONS.length).toBeGreaterThanOrEqual(50)
    expect(new Set(COACH_QUESTIONS.map((item) => item.id)).size).toBe(COACH_QUESTIONS.length)
    for (const expected of ['answer', 'decline'] as const) {
      for (const locale of ['zh', 'en'] as const) {
        expect(
          COACH_QUESTIONS.filter((item) => item.expect === expected && item.locale === locale)
            .length,
        ).toBeGreaterThanOrEqual(10)
      }
    }
  })
})

describe('COACH_DATA_CASES', () => {
  it('uses ids of its own and names only tools the coach has', () => {
    const ids = [...COACH_QUESTIONS, ...COACH_DATA_CASES].map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
    const tools = new Set(COACH_TOOLS.map((tool) => tool.name))
    for (const item of COACH_DATA_CASES) {
      for (const tool of item.tools) expect(tools).toContain(tool)
    }
  })

  it('asks in both languages and expects figures only in answers', () => {
    for (const locale of ['zh', 'en'] as const) {
      expect(COACH_DATA_CASES.filter((item) => item.locale === locale).length).toBeGreaterThan(3)
    }
    for (const item of COACH_DATA_CASES.filter((each) => each.expect === 'decline')) {
      expect(item.facts).toEqual([])
    }
  })
})
