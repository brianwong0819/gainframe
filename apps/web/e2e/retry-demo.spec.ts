import { expect, test } from '@playwright/test'

test('fails once by design, 100% @timing-demo', ({}, testInfo) => {
  expect(testInfo.retry).toBe(1)
})

test('always fails by design', () => {
  expect(true).toBe(false)
})
