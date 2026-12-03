import { describe, expect, it } from 'vitest'

import { profileSchema } from './profile.ts'

const profile = {
  id: '01936f6e-7c2a-7000-8000-000000000001',
  userId: null,
  createdAt: '2026-12-03T00:00:00.000Z',
  updatedAt: '2026-12-03T00:00:00.000Z',
  deletedAt: null,
  proteinMode: 'fixed',
  proteinValue: 140,
  kcalTarget: 2800,
  sex: null,
  birthYear: null,
  heightCm: null,
  activityLevel: null,
  phase: null,
  timeZone: 'Asia/Kuala_Lumpur',
  kcalTargetSetAt: null,
}

describe('profileSchema', () => {
  it.each(['Asia/Kuala_Lumpur', 'America/Los_Angeles', 'UTC', null])(
    'accepts the time zone %s',
    (timeZone) => {
      expect(profileSchema.safeParse({ ...profile, timeZone }).success).toBe(true)
    },
  )

  it.each(['Mars/Olympus_Mons', '', '+08:00x'])('refuses the time zone %j', (timeZone) => {
    expect(profileSchema.safeParse({ ...profile, timeZone }).success).toBe(false)
  })

  it('refuses a profile without the time zone field, as an older app would push it', () => {
    const older = Object.fromEntries(Object.entries(profile).filter(([key]) => key !== 'timeZone'))
    expect(profileSchema.safeParse(older).success).toBe(false)
  })
})
