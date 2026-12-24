import {
  type ActivityLevel,
  type BodyMetric,
  dailyProteinG,
  type Phase,
  type Profile,
  type Sex,
  toLocalDate,
} from '@gainframe/shared'

import { deviceTimeZone } from '../i18n/time-zone'

import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'

/**
 * The user's profile: the most recently updated live row. Two devices that set
 * targets before their first sync each create one; once both are synced every
 * device reads the same row, and the next change goes to it.
 */
export async function currentProfile(db: GainframeDb): Promise<Profile | undefined> {
  const live = await db.profiles.filter((profile) => profile.deletedAt === null).toArray()
  return live.reduce<Profile | undefined>(
    (latest, profile) =>
      latest === undefined || profile.updatedAt > latest.updatedAt ? profile : latest,
    undefined,
  )
}

// A profile made by the targets sheet before the calculator has been used.
const NO_BODY = {
  sex: null,
  birthYear: null,
  heightCm: null,
  activityLevel: null,
  phase: null,
} as const

export interface DailyTargets {
  proteinG: number
  kcal: number
}

// The targets as the profile stores them: protein in grams a day or per kg.
export type StoredTargets = Pick<Profile, 'proteinMode' | 'proteinValue' | 'kcalTarget'>

// `kcalTargetSetAt` moves only when the energy target or the phase changes.
function energyTargetStamp(
  repos: Repositories,
  profile: Profile,
  changes: Partial<Pick<Profile, 'kcalTarget' | 'phase'>>,
): { kcalTargetSetAt?: string } {
  const changed =
    (changes.kcalTarget !== undefined && changes.kcalTarget !== profile.kcalTarget) ||
    (changes.phase !== undefined && changes.phase !== profile.phase)
  return changed ? { kcalTargetSetAt: repos.now().toISOString() } : {}
}

/** Saves the daily targets on the current profile, creating it the first time. */
export async function saveTargets(
  db: GainframeDb,
  repos: Repositories,
  targets: StoredTargets,
): Promise<Profile> {
  return changeTargets(db, repos, () => targets)
}

/**
 * Saves the targets `change` makes from the current profile, read in the same
 * transaction: two quick taps on a stepper both count, although the screen has
 * not read the first one back yet.
 */
export async function changeTargets(
  db: GainframeDb,
  repos: Repositories,
  change: (profile: Profile | undefined) => StoredTargets,
): Promise<Profile> {
  return db.transaction('rw', db.profiles, db.outbox, async () => {
    const profile = await currentProfile(db)
    const targets = change(profile)
    return profile === undefined
      ? repos.profiles.create({
          ...targets,
          ...NO_BODY,
          timeZone: deviceTimeZone(),
          kcalTargetSetAt: repos.now().toISOString(),
        })
      : repos.profiles.update(profile.id, {
          ...targets,
          ...energyTargetStamp(repos, profile, targets),
        })
  })
}

/**
 * Sets the daily energy target alone (M4-11's suggestion and its Undo); the
 * protein target is left as it is. Does nothing before a profile exists.
 */
export async function saveKcalTarget(
  db: GainframeDb,
  repos: Repositories,
  kcalTarget: number,
): Promise<void> {
  await db.transaction('rw', db.profiles, db.outbox, async () => {
    const profile = await currentProfile(db)
    if (profile !== undefined) {
      await repos.profiles.update(profile.id, {
        kcalTarget,
        ...energyTargetStamp(repos, profile, { kcalTarget }),
      })
    }
  })
}

/**
 * Today's targets in grams and kcal, which the Food tab, Today and Progress
 * measure against, with the phase that places maintenance on the energy gauge.
 * Null before they are set, and for a g/kg protein target without a weigh-in
 * to multiply it by.
 */
export async function currentTargets(
  db: GainframeDb,
): Promise<(DailyTargets & { phase: Phase | null }) | null> {
  const [profile, weighIn] = await Promise.all([currentProfile(db), latestBodyMetric(db)])
  if (profile === undefined) return null
  const proteinG = dailyProteinG(profile, weighIn?.weightKg)
  return proteinG === null ? null : { proteinG, kcal: profile.kcalTarget, phase: profile.phase }
}

/**
 * Writes the device's time zone to the profile when it differs (M5-01), so
 * server jobs see the zone of the device used last. Run when the app opens
 * and returns to the foreground, never on a profile change: two devices in
 * different zones would otherwise rewrite it back and forth through backup.
 */
export async function recordTimeZone(
  db: GainframeDb,
  repos: Repositories,
  timeZone: string,
): Promise<void> {
  await db.transaction('rw', db.profiles, db.outbox, async () => {
    const profile = await currentProfile(db)
    if (profile !== undefined && profile.timeZone !== timeZone) {
      await repos.profiles.update(profile.id, { timeZone })
    }
  })
}

/** The latest live weigh-in, or undefined before the first. */
export async function latestBodyMetric(db: GainframeDb): Promise<BodyMetric | undefined> {
  return latestOf(db, (metric) => metric.deletedAt === null)
}

/** The latest live weigh-in with a body fat reading, for the lean mass estimate. */
export async function latestBodyFat(db: GainframeDb): Promise<BodyMetric | undefined> {
  return latestOf(db, (metric) => metric.deletedAt === null && metric.bodyFatPct !== null)
}

async function latestOf(
  db: GainframeDb,
  keep: (metric: BodyMetric) => boolean,
): Promise<BodyMetric | undefined> {
  const live = await db.bodyMetrics.filter(keep).toArray()
  return live.reduce<BodyMetric | undefined>(
    (latest, metric) =>
      latest === undefined || metric.measuredAt > latest.measuredAt ? metric : latest,
    undefined,
  )
}

export interface CalculatorAnswers {
  sex: Sex
  birthYear: number
  heightCm: number
  weightKg: number
  activityLevel: ActivityLevel
  phase: Phase
}

/**
 * Saves the calculator's answers and leaves the targets as they are, for a
 * detail to correct under targets set by hand. The weight is stored as a
 * weigh-in only when it was changed. Does nothing before a profile exists.
 */
export async function saveDetails(
  db: GainframeDb,
  repos: Repositories,
  values: {
    details: Omit<CalculatorAnswers, 'weightKg'>
    changedWeightKg: number | null
    measuredAt: string
    timeZone: string
  },
): Promise<void> {
  const { details, changedWeightKg, measuredAt, timeZone } = values
  await db.transaction('rw', db.profiles, db.bodyMetrics, db.outbox, async () => {
    const profile = await currentProfile(db)
    if (profile === undefined) return
    await repos.profiles.update(profile.id, {
      ...details,
      ...energyTargetStamp(repos, profile, details),
    })
    if (changedWeightKg !== null) {
      await createWeighIn(repos, changedWeightKg, measuredAt, timeZone)
    }
  })
}

function createWeighIn(
  repos: Repositories,
  weightKg: number,
  measuredAt: string,
  timeZone: string,
) {
  return repos.bodyMetrics.create({
    measuredAt,
    localDate: toLocalDate(measuredAt, timeZone),
    weightKg,
    bodyFatPct: null,
    skeletalMuscleKg: null,
    fatMassKg: null,
    source: 'manual',
  })
}

/**
 * Saves the calculator's answers and the targets it suggested in one
 * transaction: the profile's body fields and targets, and the weight as a
 * weigh-in (M4-02 starts its trend from it). The protein target keeps the
 * profile's mode: grams a day, or the phase's grams per kg. A weight equal to
 * the latest weigh-in of the same day is not stored twice.
 */
export async function applyEstimate(
  db: GainframeDb,
  repos: Repositories,
  values: {
    answers: CalculatorAnswers
    targets: DailyTargets & { proteinGPerKg: number }
    measuredAt: string
    timeZone: string
  },
): Promise<void> {
  const { weightKg, ...body } = values.answers
  await db.transaction('rw', db.profiles, db.bodyMetrics, db.outbox, async () => {
    const profile = await currentProfile(db)
    const perKg = profile?.proteinMode === 'perKg'
    const fields = {
      ...body,
      proteinMode: perKg ? ('perKg' as const) : ('fixed' as const),
      proteinValue: perKg ? values.targets.proteinGPerKg : values.targets.proteinG,
      kcalTarget: values.targets.kcal,
    }
    if (profile === undefined) {
      await repos.profiles.create({
        ...fields,
        timeZone: values.timeZone,
        kcalTargetSetAt: repos.now().toISOString(),
      })
    } else {
      await repos.profiles.update(profile.id, {
        ...fields,
        ...energyTargetStamp(repos, profile, fields),
      })
    }

    const localDate = toLocalDate(values.measuredAt, values.timeZone)
    const latest = await latestBodyMetric(db)
    if (latest?.localDate === localDate && latest.weightKg === weightKg) return
    await createWeighIn(repos, weightKg, values.measuredAt, values.timeZone)
  })
}
