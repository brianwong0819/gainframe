import { describe, expect, it } from 'vitest'

import { answerTextReader } from './answer-text.ts'

// Feeds the JSON in pieces of every size and joins what the reader returns.
function readAll(json: string, size: number): string {
  const read = answerTextReader()
  let text = ''
  for (let at = 0; at < json.length; at += size) text += read(json.slice(at, at + size))
  return text
}

describe('answerTextReader', () => {
  it('returns the answer text exactly as JSON.parse does, however the reply is split', () => {
    const text = '卧推 3 周没涨：60 kg × 5。\n先把 "休息" 拉到 3 分钟\\再加 2.5 kg。'
    const json = JSON.stringify({ kind: 'answer', text })
    const escaped = json.replace('卧', '\\u5367')
    for (const size of [1, 2, 3, 5, 8, 64]) {
      expect(readAll(json, size)).toBe(text)
      expect(readAll(escaped, size)).toBe(text)
    }
  })

  it('accepts spaces around the key and ignores what follows the text', () => {
    expect(readAll('{ "kind": "answer", "text" : "Eat more." }', 4)).toBe('Eat more.')
  })

  it('returns nothing for a decline', () => {
    expect(readAll('{"kind":"decline"}', 3)).toBe('')
  })
})
