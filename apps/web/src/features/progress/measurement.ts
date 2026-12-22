import { bodyMeasurementSchema, type BodySite, domainConfig } from '@gainframe/shared'

const { stepCm, startCm } = domainConfig.bodyMeasurement

// A typed circumference on the tape's 0.1 cm grid, or null for anything the
// schema would reject. A comma is read as the decimal point.
export function parseCircumference(text: string): number | null {
  if (text.trim() === '') return null
  const value = Math.round(Number(text.trim().replace(',', '.')) * 10) / 10
  return bodyMeasurementSchema.shape.valueCm.safeParse(value).success ? value : null
}

/**
 * A site's value after one tap on its stepper. The first tap, on either
 * button, takes the last value as measured again (or the site's usual start),
 * so a site that has not changed is one tap; later taps move it. A tap past
 * the accepted range changes nothing.
 */
export function stepCircumference(
  site: BodySite,
  value: number | undefined,
  last: number | undefined,
  direction: -1 | 1,
): number {
  if (value === undefined) return last ?? startCm[site]
  return parseCircumference(String(value + direction * stepCm)) ?? value
}
