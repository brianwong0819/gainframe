import { toLocalDate } from '@gainframe/shared'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  applyEstimate,
  changeTargets,
  currentProfile,
  currentTargets,
  latestBodyFat,
  latestBodyMetric,
  recordTimeZone,
  saveDetails,
  saveKcalTarget,
  saveTargets,
} from './profile'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'

let db: GainframeDb
let clock: Date
let repos: ReturnType<typeof createRepositories>

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-11-22T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
})

afterEach(() => {
  db.close()
})

const noBody = {
  sex: null,
  birthYear: null,
  heightCm: null,
  activityLevel: null,
  phase: null,
  timeZone: null,
  kcalTargetSetAt: null,
} as const

const weighIn = (weightKg: number, measuredAt: string, bodyFatPct: number | null = null) =>
  repos.bodyMetrics.create({
    measuredAt,
    localDate: toLocalDate(measuredAt, 'UTC'),
    weightKg,
    bodyFatPct,
    skeletalMuscleKg: null,
    fatMassKg: null,
    source: 'manual',
  })

const fixed = (proteinValue: number, kcalTarget: number) =>
  ({ proteinMode: 'fixed', proteinValue, kcalTarget }) as const

describe('daily targets', () => {
  it('has no profile until targets are saved', async () => {
    expect(await currentProfile(db)).toBeUndefined()
  })

  it('creates the profile once and updates it after', async () => {
    const created = await saveTargets(db, repos, fixed(140, 2800))
    clock = new Date('2026-11-22T11:00:00.000Z')
    const updated = await saveTargets(db, repos, fixed(150, 2900))

    expect(updated.id).toBe(created.id)
    expect(await currentProfile(db)).toMatchObject({
      proteinMode: 'fixed',
      proteinValue: 150,
      kcalTarget: 2900,
    })
    expect(await db.profiles.count()).toBe(1)
    expect(await db.outbox.count()).toBe(2)
  })

  it('works out each change from the targets the one before it stored', async () => {
    await saveTargets(db, repos, fixed(140, 2800))
    const raise = () =>
      changeTargets(db, repos, (profile) => {
        if (profile === undefined) throw new Error('expected a stored profile')
        return fixed(profile.proteinValue + 5, profile.kcalTarget)
      })
    await Promise.all([raise(), raise()])

    expect((await currentProfile(db))?.proteinValue).toBe(150)
  })

  it('reads the latest of two profiles made on two devices, and writes to it', async () => {
    const older = await repos.profiles.create({
      proteinMode: 'fixed',
      proteinValue: 120,
      kcalTarget: 2500,
      ...noBody,
    })
    clock = new Date('2026-11-22T11:00:00.000Z')
    const newer = await repos.profiles.create({
      proteinMode: 'fixed',
      proteinValue: 160,
      kcalTarget: 3000,
      ...noBody,
    })
    expect((await currentProfile(db))?.id).toBe(newer.id)

    clock = new Date('2026-11-22T12:00:00.000Z')
    await saveTargets(db, repos, fixed(155, 3000))
    expect((await currentProfile(db))?.id).toBe(newer.id)
    expect((await db.profiles.get(older.id))?.proteinValue).toBe(120)
  })

  it('works out a g/kg protein target from the latest weigh-in', async () => {
    await saveTargets(db, repos, { proteinMode: 'perKg', proteinValue: 2, kcalTarget: 2800 })
    expect(await currentTargets(db)).toBeNull()
    await weighIn(70.4, '2026-11-21T01:00:00.000Z')
    await weighIn(71.2, '2026-11-22T01:00:00.000Z')
    expect(await currentTargets(db)).toEqual({ proteinG: 142, kcal: 2800, phase: null })
  })

  it('reads a fixed protein target as it is', async () => {
    expect(await currentTargets(db)).toBeNull()
    await saveTargets(db, repos, fixed(140, 2800))
    expect(await currentTargets(db)).toEqual({ proteinG: 140, kcal: 2800, phase: null })
  })

  it('changes the energy target alone, and nothing before a profile exists', async () => {
    await saveKcalTarget(db, repos, 3000)
    expect(await db.profiles.count()).toBe(0)
    await saveTargets(db, repos, { proteinMode: 'perKg', proteinValue: 2, kcalTarget: 2800 })
    await saveKcalTarget(db, repos, 2950)
    expect(await currentProfile(db)).toMatchObject({
      proteinMode: 'perKg',
      proteinValue: 2,
      kcalTarget: 2950,
    })
  })

  it('ignores a deleted profile', async () => {
    const profile = await saveTargets(db, repos, fixed(140, 2800))
    await repos.profiles.remove(profile.id)
    expect(await currentProfile(db)).toBeUndefined()
  })
})

describe('saveDetails', () => {
  const details = {
    sex: 'female',
    birthYear: 1998,
    heightCm: 160,
    activityLevel: 'light',
    phase: 'bulk',
  } as const
  const save = (changedWeightKg: number | null) =>
    saveDetails(db, repos, {
      details,
      changedWeightKg,
      measuredAt: '2026-11-22T16:30:00.000Z',
      timeZone: 'Asia/Kuala_Lumpur',
    })

  it('changes the details and leaves the targets and the weigh-ins alone', async () => {
    await saveTargets(db, repos, fixed(140, 2800))
    await save(null)
    expect(await currentProfile(db)).toMatchObject({
      ...details,
      proteinMode: 'fixed',
      proteinValue: 140,
      kcalTarget: 2800,
    })
    expect(await db.bodyMetrics.count()).toBe(0)
  })

  it('stores a changed weight as a weigh-in on the local day', async () => {
    await saveTargets(db, repos, fixed(140, 2800))
    await save(61.5)
    expect(await latestBodyMetric(db)).toMatchObject({ weightKg: 61.5, localDate: '2026-11-23' })
  })

  it('writes nothing before there are targets', async () => {
    await save(61.5)
    expect(await db.profiles.count()).toBe(0)
    expect(await db.bodyMetrics.count()).toBe(0)
  })
})

describe('applyEstimate', () => {
  const answers = {
    sex: 'male',
    birthYear: 2001,
    heightCm: 175,
    weightKg: 62,
    activityLevel: 'moderate',
    phase: 'bulk',
  } as const
  const apply = (weightKg: number, measuredAt: string) =>
    applyEstimate(db, repos, {
      answers: { ...answers, weightKg },
      targets: { proteinG: 125, proteinGPerKg: 2, kcal: 2750 },
      measuredAt,
      timeZone: 'Asia/Kuala_Lumpur',
    })

  it('stores the answers and targets on the profile and the weight as a weigh-in', async () => {
    await saveTargets(db, repos, fixed(140, 2800))
    await apply(62, '2026-11-22T16:30:00.000Z')

    expect(await db.profiles.count()).toBe(1)
    expect(await currentProfile(db)).toMatchObject({
      sex: 'male',
      birthYear: 2001,
      heightCm: 175,
      activityLevel: 'moderate',
      phase: 'bulk',
      proteinValue: 125,
      kcalTarget: 2750,
    })
    // 16:30 UTC is 00:30 the next day in Kuala Lumpur.
    expect(await latestBodyMetric(db)).toMatchObject({
      weightKg: 62,
      localDate: '2026-11-23',
      source: 'manual',
    })
  })

  it('keeps a g/kg protein target in g/kg', async () => {
    await saveTargets(db, repos, { proteinMode: 'perKg', proteinValue: 1.6, kcalTarget: 2800 })
    await apply(62, '2026-11-23T01:00:00.000Z')
    expect(await currentProfile(db)).toMatchObject({ proteinMode: 'perKg', proteinValue: 2 })
    expect(await currentTargets(db)).toEqual({ proteinG: 124, kcal: 2750, phase: 'bulk' })
  })

  it('finds the latest weigh-in with a body fat reading', async () => {
    await weighIn(62, '2026-11-20T01:00:00.000Z', 14)
    await weighIn(62.4, '2026-11-22T01:00:00.000Z')
    expect(await latestBodyFat(db)).toMatchObject({ weightKg: 62, bodyFatPct: 14 })
  })

  it('does not store the same weight twice on one day, but keeps a changed one', async () => {
    await apply(62, '2026-11-23T01:00:00.000Z')
    await apply(62, '2026-11-23T02:00:00.000Z')
    expect(await db.bodyMetrics.count()).toBe(1)
    await apply(62.5, '2026-11-23T03:00:00.000Z')
    expect(await db.bodyMetrics.count()).toBe(2)
    expect((await latestBodyMetric(db))?.weightKg).toBe(62.5)
  })
})

describe('the profile time zone', () => {
  it('starts as the zone of the device that made the profile', async () => {
    await saveTargets(db, repos, fixed(140, 2800))
    expect((await currentProfile(db))?.timeZone).toBe('America/Los_Angeles')
  })

  it('takes the zone of the device that opens the app, and queues it for backup', async () => {
    await saveTargets(db, repos, fixed(140, 2800))
    await recordTimeZone(db, repos, 'Asia/Kuala_Lumpur')
    expect((await currentProfile(db))?.timeZone).toBe('Asia/Kuala_Lumpur')
    expect(await db.outbox.count()).toBe(2)
  })

  it('writes nothing when the zone is unchanged or there is no profile yet', async () => {
    await recordTimeZone(db, repos, 'Asia/Kuala_Lumpur')
    expect(await db.profiles.count()).toBe(0)

    await saveTargets(db, repos, fixed(140, 2800))
    await recordTimeZone(db, repos, 'America/Los_Angeles')
    expect(await db.outbox.count()).toBe(1)
  })
})

describe('when the energy target was set', () => {
  it('moves with a new energy target or phase, and not with the protein target or time zone', async () => {
    const created = await saveTargets(db, repos, fixed(140, 2800))
    expect(created.kcalTargetSetAt).toBe('2026-11-22T10:00:00.000Z')

    clock = new Date('2026-11-23T10:00:00.000Z')
    await saveTargets(db, repos, fixed(150, 2800))
    await recordTimeZone(db, repos, 'Asia/Kuala_Lumpur')
    expect((await currentProfile(db))?.kcalTargetSetAt).toBe('2026-11-22T10:00:00.000Z')

    clock = new Date('2026-11-24T10:00:00.000Z')
    await saveKcalTarget(db, repos, 2950)
    expect((await currentProfile(db))?.kcalTargetSetAt).toBe('2026-11-24T10:00:00.000Z')
  })
})
