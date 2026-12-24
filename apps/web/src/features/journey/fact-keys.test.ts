import { FUN_FACT_IDS } from '@gainframe/shared'
import { createTranslator } from 'next-intl'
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

  it('counts one and many in English', () => {
    const t = createTranslator({ locale: 'en', messages: en, namespace: 'journey.funFacts.fact' })
    expect(t('foodLogged.unit', { perCell: 1 })).toBe('Each cell = 1 day logged')
    expect(t('foodLogged.unit', { perCell: 5 })).toBe('Each cell = 5 days logged')
    expect(t('restFootball.title', { matches: 1 })).toBe('1 football match of rest')
    expect(t('restFootball.title', { matches: 1.5 })).toBe('1.5 football matches of rest')
  })
})
