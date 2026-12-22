import { expect, test } from 'vitest'

import { scrollToShow } from './set-in-view'

const view = { top: 80, bottom: 460 }

test('a visible row does not scroll', () => {
  expect(scrollToShow({ top: 300, bottom: 348 }, { top: 200, bottom: 700 }, view)).toBe(0)
})

test('a row under the panel brings its whole card when it fits', () => {
  expect(scrollToShow({ top: 480, bottom: 528 }, { top: 390, bottom: 640 }, view)).toBe(180)
})

test('a card taller than the room keeps its heading at the top', () => {
  expect(scrollToShow({ top: 480, bottom: 528 }, { top: 390, bottom: 900 }, view)).toBe(310)
})

test('a late row of a tall card still clears the panel', () => {
  expect(scrollToShow({ top: 900, bottom: 948 }, { top: 390, bottom: 1000 }, view)).toBe(488)
})

test('a row above the screen comes back with its heading', () => {
  expect(scrollToShow({ top: -200, bottom: -152 }, { top: -300, bottom: 0 }, view)).toBe(-380)
})
