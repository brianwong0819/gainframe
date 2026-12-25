import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  addDays,
  bestWeightKg,
  builtInId,
  type LocalDate,
  previousPerformance,
  setsOfTurn,
  type WorkoutSet,
} from '@gainframe/shared'
import { AWKWARD, AWKWARD_TODAY, AWKWARD_ZONE, awkwardLog } from '@gainframe/shared/awkward-log'

import { createCustomExerciseStore } from './custom-exercises'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'
import { createWeightUnitStore } from './weight-units'
import { loadActive } from './load-active'
import { createWorkoutSession } from './workout-session'

// Starts the next workout on every training day of the awkward log (M9-12) and
// checks what it prefills: the rules together, as the app runs them.

let db: GainframeDb

beforeEach(() => {
  db = new GainframeDb('awkward', { indexedDB: new IDBFactory(), IDBKeyRange })
})

afterEach(() => {
  db.close()
})

/** The workout the app starts on `day`, with the log as it stood the day before. */
async function startOn(day: LocalDate) {
  const log = awkwardLog(addDays(day, -1))
  const clock = () => new Date(`${day}T11:00:00.000Z`)
  const repos = createRepositories(db, clock)
  await Promise.all([
    db.workouts.bulkPut(log.workouts),
    db.workoutExercises.bulkPut(log.slots),
    db.workoutSets.bulkPut(log.sets),
    db.exercises.bulkPut(log.custom),
    db.plans.bulkPut(log.plans),
    db.planDays.bulkPut(log.planDays),
    db.planItems.bulkPut(log.planItems),
    // The week is started in advance, on its first day.
    db.lighterWeeks.bulkPut(awkwardLog(day).lighterWeeks),
  ])
  for (const [exerciseId, unit] of log.units) {
    await createWeightUnitStore(db, repos).set(exerciseId, unit)
  }
  const session = createWorkoutSession(db, repos, clock)
  await session.startFromPlanDay(log.planDays[0]?.id ?? '', AWKWARD_ZONE)
  const state = await loadActive(session)
  if (state === null) throw new Error('No workout')
  return { log, state }
}

const topKg = (sets: readonly WorkoutSet[]) =>
  bestWeightKg(sets.map((set) => ({ ...set, completedAt: set.createdAt }))) ?? 0

describe('the next workout on an awkward log', () => {
  const trainingDays = awkwardLog().workouts.map(({ localDate }) => localDate)
  const days = [...new Set([...trainingDays, AWKWARD_TODAY, addDays(AWKWARD_TODAY, 90)])]

  it.each(days)('plans the working sets of %s from the last weights', async (day) => {
    const { log, state } = await startOn(day)
    expect(state.slots).toHaveLength(log.planItems.length)
    for (const [index, { slot, sets, progression }] of state.slots.entries()) {
      const planned = log.planItems[index]?.targetSets ?? 0
      expect(sets).toHaveLength(state.lighter ? Math.ceil(planned / 2) : planned)
      expect(sets.filter(({ kind }) => kind === 'warmup')).toEqual([])

      // The heavy and the light bench each start from their own last weight.
      const of = { exerciseId: slot.exerciseId, before: `${day}T00:00:00.000Z` }
      const same = state.slots.filter((other) => other.slot.exerciseId === slot.exerciseId)
      const own = setsOfTurn({
        slots: log.slots,
        sets: log.sets.filter(({ exerciseId }) => exerciseId === slot.exerciseId),
        turn: same.findIndex((other) => other.slot.id === slot.id),
        turns: same.length,
      })
      const last = previousPerformance({ ...of, workouts: log.workouts, sets: own })
      const lastKg = topKg(last)
      if (lastKg === 0) continue
      const context = `${slot.exerciseId} on ${day}`
      for (const { weightKg } of sets) expect(weightKg, context).toBeGreaterThan(0)
      // Only a first workout after a break starts lighter than the last one, and a
      // lighter week adds no weight.
      const back = progression?.kind === 'easeBack' && progression.workout === 1
      if (!back) expect(topKg(sets), context).toBeGreaterThanOrEqual(lastKg)
      if (back || state.lighter) expect(topKg(sets), context).toBeLessThanOrEqual(lastKg)
    }
  })

  it('goes on after the lighter week from the weight added in it', async () => {
    const { state } = await startOn(addDays(AWKWARD_TODAY, -21))
    const pushdown = state.slots.find(({ slot }) => slot.exerciseId === AWKWARD.pushdown)
    expect(pushdown?.sets.map(({ weightKg }) => weightKg)).toEqual([27.5, 27.5, 27.5])
  })
})

describe('sets logged under the wrong exercise (M1-35)', () => {
  // Every rule reads these rows, and none of them their `updatedAt`.
  const contents = (rows: readonly { id: string; updatedAt: string }[]) =>
    rows.map((row) => ({ ...row, updatedAt: null })).toSorted((a, b) => a.id.localeCompare(b.id))

  // Stores the log with the bench press of the picked workouts under `wrongId`.
  async function storeWithSlip(wrongId: string, picked: (workoutId: string) => boolean) {
    const log = awkwardLog()
    const slipped = <T extends { exerciseId: string }>(row: T, workoutId: string): T =>
      row.exerciseId === AWKWARD.bench && picked(workoutId) ? { ...row, exerciseId: wrongId } : row
    await db.workouts.bulkPut(log.workouts)
    await db.workoutExercises.bulkPut(log.slots.map((slot) => slipped(slot, slot.workoutId)))
    await db.workoutSets.bulkPut(log.sets.map((set) => slipped(set, set.workoutId)))
    return log
  }

  async function expectAsLogged(log: ReturnType<typeof awkwardLog>) {
    expect(contents(await db.workoutExercises.toArray())).toEqual(contents(log.slots))
    expect(contents(await db.workoutSets.toArray())).toEqual(contents(log.sets))
  }

  it('leaves the log as if it was right from the start once they are changed', async () => {
    const day = addDays(AWKWARD_TODAY, -40)
    const slip = awkwardLog().workouts.findLast(({ localDate }) => localDate <= day)?.id
    // A barbell exercise the log never uses.
    const wrongId = builtInId(2)
    const log = await storeWithSlip(wrongId, (workoutId) => workoutId === slip)
    const slots = await db.workoutExercises.where('exerciseId').equals(wrongId).toArray()
    expect(slots.length).toBeGreaterThan(1)
    const session = createWorkoutSession(db, createRepositories(db))
    for (const { id } of slots) await session.changeExercise(id, AWKWARD.bench)
    await expectAsLogged(log)
  })

  it('leaves the log as if one exercise was used once its copy is merged', async () => {
    const repos = createRepositories(db)
    const twin = await repos.exercises.create({
      nameZh: '卧推',
      nameEn: null,
      muscle: 'chest',
      secondaryMuscles: [],
      equipment: 'barbell',
      defaultRestS: 90,
      cues: null,
      logType: 'weight_reps',
    })
    const half = new Set(awkwardLog().workouts.flatMap(({ id }, n) => (n % 2 === 0 ? [id] : [])))
    const log = await storeWithSlip(twin.id, (workoutId) => half.has(workoutId))
    await createCustomExerciseStore(db, repos).merge(twin.id, AWKWARD.bench)
    await expectAsLogged(log)
  })
})
