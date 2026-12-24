import { describe, expect, it } from 'vitest'

import { correctionLines, visionIds } from './estimate.ts'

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
