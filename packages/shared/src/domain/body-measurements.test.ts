import { describe, expect, it } from 'vitest'

import { domainConfig } from '../config.ts'
import {
  type BodyMeasurement,
  bodyMeasurementSchema,
  type BodySite,
  bodySiteSchema,
} from '../schemas/body-measurement.ts'
import { measurementHistory, usualSites } from './body-measurements.ts'

let nextId = 0
function measured(
  site: BodySite,
  localDate: string,
  valueCm: number,
  { time = '07:00', deleted = false } = {},
): BodyMeasurement {
  nextId += 1
  const instant = `${localDate}T${time}:00.000Z`
  return bodyMeasurementSchema.parse({
    id: `019b0000-0000-7000-8000-${String(nextId).padStart(12, '0')}`,
    userId: null,
    createdAt: instant,
    updatedAt: instant,
    deletedAt: deleted ? instant : null,
    measuredAt: instant,
    localDate,
    site,
    valueCm,
  })
}

describe('measurementHistory', () => {
  it('lists each measured site from the top of the body down, oldest point first', () => {
    const history = measurementHistory([
      measured('waist', '2026-12-15', 74.5),
      measured('leftArm', '2026-12-15', 34.3),
      measured('leftArm', '2026-12-01', 34),
    ])
    expect(history.map(({ site }) => site)).toEqual(['leftArm', 'waist'])
    expect(history[0]?.points.map(({ valueCm }) => valueCm)).toEqual([34, 34.3])
  })

  it('gives the change against the measurement before, without float drift', () => {
    const [arm] = measurementHistory([
      measured('leftArm', '2026-12-01', 34),
      measured('leftArm', '2026-12-08', 34.3),
      measured('leftArm', '2026-12-15', 34.1),
    ])
    expect(arm?.points.map(({ changeCm }) => changeCm)).toEqual([null, 0.3, -0.2])
    expect(arm?.latest).toMatchObject({ localDate: '2026-12-15', valueCm: 34.1 })
  })

  it('keeps the later of two rows for the same day', () => {
    const [arm] = measurementHistory([
      measured('leftArm', '2026-12-15', 34.5, { time: '20:00' }),
      measured('leftArm', '2026-12-15', 43.5, { time: '07:00' }),
    ])
    expect(arm?.points.map(({ valueCm }) => valueCm)).toEqual([34.5])
  })

  it('leaves out deleted rows, and a site with nothing else', () => {
    const history = measurementHistory([
      measured('leftArm', '2026-12-01', 34),
      measured('leftArm', '2026-12-08', 43, { deleted: true }),
      measured('waist', '2026-12-08', 74, { deleted: true }),
    ])
    expect(history).toHaveLength(1)
    expect(history[0]?.latest.valueCm).toBe(34)
  })
})

describe('usualSites', () => {
  it('starts with the usual few before any measurement', () => {
    expect(usualSites([])).toEqual(domainConfig.bodyMeasurement.firstSites)
  })

  it('offers what was measured on the most recent day', () => {
    const history = measurementHistory([
      measured('hips', '2026-12-01', 92),
      measured('waist', '2026-12-15', 74),
      measured('leftArm', '2026-12-15', 34),
    ])
    expect(usualSites(history)).toEqual(['leftArm', 'waist'])
  })
})

describe('bodyMeasurement config', () => {
  it('starts every site at a value the schema accepts', () => {
    for (const site of bodySiteSchema.options) {
      const start = domainConfig.bodyMeasurement.startCm[site]
      expect(bodyMeasurementSchema.shape.valueCm.safeParse(start).success, site).toBe(true)
    }
  })
})
