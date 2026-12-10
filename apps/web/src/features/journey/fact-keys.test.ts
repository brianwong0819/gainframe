import { FUN_FACT_IDS } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import en from '../../../messages/en.json'
import zh from '../../../messages/zh.json'

import { factKeys } from './fact-keys'

describe('fun fact wording', () => {
  it('words every template in both catalogs, and nothing else', () => {
    for (const catalog of [en, zh]) {
      const { fact } = catalog.journey.funFacts
      expect(Object.keys(fact).sort()).toEqual([...FUN_FACT_IDS].sort())
      for (const id of FUN_FACT_IDS) {
        expect(factKeys(catalog.journey.funFacts).isFact(id), id).toBe(true)
      }
    }
  })
})
