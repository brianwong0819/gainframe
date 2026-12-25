import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { correctionLines, TEXT_MEAL_SYSTEM, VISION_SYSTEM, visionIds } from './estimate.ts'

// Both prompts hold every name and alias of the food table, so a change to the
// table changes them unseen. Names that only search needs go to
// `everyday-names.ts`. A prompt changed on purpose runs its eval, then gets its
// new hash here.
describe('estimate prompts', () => {
  it.each([
    ['photo', VISION_SYSTEM, 'da28e57e56c2d907bd7c8487c3a2724e96b732abb9dcb66e3f31977a3646dc04'],
    ['text', TEXT_MEAL_SYSTEM, '47936ec5528db16e41588fb0f43b073102208c16a68d467a93f2078295555137'],
  ])('keeps the %s prompt as it was last reviewed', (_, system, hash) => {
    expect(createHash('sha256').update(system).digest('hex')).toBe(hash)
  })
})

describe('correctionLines', () => {
  it('names the entry that replaced one the table no longer has', () => {
    const [line] = correctionLines(visionIds, [
      {
        estimate: {
          seen: 'fried triangle pastry',
          entryId: 'sgfoodid-F05020106',
          grams: 80,
          confidence: 'medium',
          alternativeIds: [],
          proteinPer100G: null,
          kcalPer100G: null,
          remember: true,
          oilSauce: 'usual',
        },
        name: 'Curry puff',
        grams: 90,
      },
    ])
    expect(line).toContain(`${visionIds.toPrompt('myfcd-R216012')} "Samosa", 80 g`)
  })
})
