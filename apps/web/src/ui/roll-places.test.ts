import { expect, test } from 'vitest'

import { rollPlaces } from './roll-places'

const byPlace = (text: string) => {
  const chars = Array.from(text)
  return new Map(rollPlaces(chars).map((place, index) => [place, chars[index]]))
}

test('a digit keeps its place when decimals come or go', () => {
  expect(byPlace('47.5')).toEqual(
    new Map([
      [2, '4'],
      [1, '7'],
      [0, '.'],
      [-1, '5'],
    ]),
  )
  expect(byPlace('50')).toEqual(
    new Map([
      [2, '5'],
      [1, '0'],
    ]),
  )
})

test('a number without decimals, a time and a word count from their end', () => {
  expect(rollPlaces(Array.from('1,250'))).toEqual([5, 4, 3, 2, 1])
  expect(rollPlaces(Array.from('1:30'))).toEqual([4, 3, 2, 1])
  expect(rollPlaces(Array.from('自重'))).toEqual([2, 1])
})
