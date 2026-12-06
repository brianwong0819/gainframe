import { describe, expect, it } from 'vitest'

import { coachReplySchema } from './coach.ts'

describe('coachReplySchema', () => {
  it('takes an answer with text, or a decline without any', () => {
    expect(coachReplySchema.parse({ kind: 'answer', text: '先吃够蛋白质。' })).toEqual({
      kind: 'answer',
      text: '先吃够蛋白质。',
    })
    expect(coachReplySchema.parse({ kind: 'decline' })).toEqual({ kind: 'decline' })
  })

  it('rejects a decline that carries text of its own, and an empty answer', () => {
    expect(coachReplySchema.safeParse({ kind: 'decline', text: 'No.' }).success).toBe(false)
    expect(coachReplySchema.safeParse({ kind: 'answer', text: '' }).success).toBe(false)
  })
})
