import { domainConfig } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { parseCircumference, stepCircumference } from './measurement'

describe('parseCircumference', () => {
  it('reads a point or a comma and rounds to a tenth', () => {
    expect(parseCircumference('34.25')).toBe(34.3)
    expect(parseCircumference(' 34,2 ')).toBe(34.2)
  })

  it('refuses empty text, words and lengths no body has', () => {
    for (const text of ['', '  ', 'abc', '3.4', '340']) expect(parseCircumference(text)).toBeNull()
  })
})

describe('stepCircumference', () => {
  it('takes the last value on the first tap of either button', () => {
    expect(stepCircumference('leftArm', undefined, 34.2, 1)).toBe(34.2)
    expect(stepCircumference('leftArm', undefined, 34.2, -1)).toBe(34.2)
  })

  it("starts a site never measured at the site's usual value", () => {
    const { startCm } = domainConfig.bodyMeasurement
    expect(stepCircumference('waist', undefined, undefined, 1)).toBe(startCm.waist)
  })

  it('moves by half a centimetre after that, and stops at the range', () => {
    expect(stepCircumference('leftArm', 34.2, 34.2, 1)).toBe(34.7)
    expect(stepCircumference('leftArm', 34.2, 34.2, -1)).toBe(33.7)
    expect(stepCircumference('leftArm', 10, 34.2, -1)).toBe(10)
  })
})
