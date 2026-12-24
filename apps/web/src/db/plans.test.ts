import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES, PLAN_TEMPLATES, toLocalDate } from '@gainframe/shared'

import { clearAllData } from './clear'
import { loadActive } from './load-active'
import { createPlanStore, type PlanStore } from './plans'
import { createRepositories, type Repositories } from './repositories'
import { GainframeDb } from './schema'
import { applyPulledPage } from './sync'
import { createWorkoutSession } from './workout-session'

const BENCH = '00000000-0000-7000-8000-000000000001'
const SQUAT = '00000000-0000-7000-8000-000000000002'

const SESSION = {
  userId: 'sub-1',
  email: 'someone@example.com',
  accessToken: 'access',
  accessExpiresAt: '2026-11-09T11:00:00.000Z',
  refreshToken: 'refresh',
  expired: false,
  method: 'email',
}

let db: GainframeDb
let repos: Repositories
let plans: PlanStore
let clock: Date

beforeEach(() => {
  db = new GainframeDb('test', { indexedDB: new IDBFactory(), IDBKeyRange })
  clock = new Date('2026-11-09T10:00:00.000Z')
  repos = createRepositories(db, () => clock)
  plans = createPlanStore(db, repos, () => clock)
})

afterEach(() => {
  db.close()
})

async function finishedWorkout(planDayId: string) {
  const startedAt = clock.toISOString()
  clock = new Date(clock.getTime() + 86_400_000)
  return repos.workouts.create({
    startedAt,
    endedAt: new Date(Date.parse(startedAt) + 3_600_000).toISOString(),
    planDayId,
    localDate: toLocalDate(startedAt, 'Asia/Kuala_Lumpur'),
    note: null,
    restStartedAt: null,
    restEndsAt: null,
  })
}

describe('plan store', () => {
  it('keeps one active plan and switches it', async () => {
    const ppl = await repos.plans.create({ name: 'Push Pull Legs', activatedAt: null })
    const upperLower = await repos.plans.create({ name: 'Upper Lower', activatedAt: null })
    expect(await plans.activePlan()).toBeUndefined()

    await plans.setActivePlan(ppl.id)
    expect((await plans.activePlan())?.id).toBe(ppl.id)
    clock = new Date(clock.getTime() + 60_000)
    await plans.setActivePlan(upperLower.id)
    expect((await plans.activePlan())?.id).toBe(upperLower.id)
    const listed = await plans.list()
    expect(listed.filter(({ active }) => active).map(({ plan }) => plan.id)).toEqual([
      upperLower.id,
    ])
    expect((await plans.load(ppl.id))?.active).toBe(false)
  })

  it('copies a template into a new active plan in the app language', async () => {
    const own = await plans.create('Mine', 'Day 1')
    clock = new Date(clock.getTime() + 60_000)
    const template = PLAN_TEMPLATES[0]
    if (template === undefined) throw new Error('No plan templates')
    const plan = await plans.createFromTemplate(template, 'zh')

    expect(plan.name).toBe(template.nameZh)
    expect((await plans.activePlan())?.id).toBe(plan.id)
    expect((await plans.activePlan())?.id).not.toBe(own.id)
    const state = await plans.load(plan.id)
    expect(state?.days.map(({ day }) => day.name)).toEqual(template.days.map((d) => d.nameZh))
    expect(
      state?.days.map(({ items }) =>
        items.map(({ exerciseId, targetSets, repsMin, repsMax, restS }) => ({
          exerciseId,
          targetSets,
          repsMin,
          repsMax,
          restS,
        })),
      ),
    ).toEqual(template.days.map((day) => day.items.map((item) => ({ ...item, restS: null }))))
  })

  it('has no active plan once the active plan is deleted', async () => {
    const plan = await repos.plans.create({ name: 'Push Pull Legs', activatedAt: null })
    await plans.setActivePlan(plan.id)
    await repos.plans.remove(plan.id)
    expect(await plans.activePlan()).toBeUndefined()
    await expect(plans.setActivePlan(plan.id)).rejects.toThrow()
  })

  // The choice used to be a device setting, so a device cleared and downloaded
  // again (sign out and in, "Clear all data", a second device) lost it.
  it('backs up which plan is active, so a device that downloads the account again keeps it', async () => {
    await plans.create('Push Pull Legs', 'Push')
    const upperLower = await plans.create('Upper Lower', 'Upper')
    await db.outbox.clear()
    await plans.setActivePlan(upperLower.id)
    expect(await db.outbox.toArray()).toEqual([
      expect.objectContaining({ table: 'plans', rowId: upperLower.id }),
    ])

    const account = [
      ...(await db.plans.toArray()).map((row) => ({ table: 'plans' as const, row })),
      ...(await db.planDays.toArray()).map((row) => ({ table: 'planDays' as const, row })),
    ]
    await db.settings.put({ key: 'authSession', value: JSON.stringify(SESSION) })
    await clearAllData(db, { keepSession: true })
    expect(await plans.activePlan()).toBeUndefined()

    expect(await applyPulledPage(db, SESSION.userId, account, 1)).toEqual([])
    expect((await plans.activePlan())?.id).toBe(upperLower.id)
    expect((await plans.upNext())?.plan.id).toBe(upperLower.id)
  })

  it("offers the active plan's day after its latest finished workout", async () => {
    expect(await plans.upNext()).toBeNull()
    const plan = await plans.create('Push Pull Legs', 'Push')
    const pull = await plans.addDay(plan.id, 'Pull')
    const legs = await plans.addDay(plan.id, 'Legs')
    const row = await plans.addItem(pull.id, BENCH)
    const push = (await plans.upNext())?.day
    if (push === undefined) throw new Error('No first day')
    expect(await plans.upNext()).toMatchObject({ plan, day: push, n: 1, items: [] })

    await finishedWorkout(push.id)
    expect(await plans.upNext()).toMatchObject({ day: pull, n: 2, items: [row] })
    expect((await plans.upNext())?.days.map((day) => day.name)).toEqual(['Push', 'Pull', 'Legs'])
    await finishedWorkout(pull.id)
    await finishedWorkout(legs.id)
    expect((await plans.upNext())?.day).toEqual(push)
  })

  it('offers a day again after a workout given up in its warm-up', async () => {
    const plan = await plans.create('Push Pull', 'Push')
    const pull = await plans.addDay(plan.id, 'Pull')
    const push = (await plans.upNext())?.day
    await finishedWorkout(push?.id ?? '')
    // Two in a row: the day stays the same.
    for (let n = 0; n < 2; n += 1) {
      const { id: workoutId } = await finishedWorkout(pull.id)
      await repos.workoutSets.create({
        workoutExerciseId: workoutId,
        workoutId,
        exerciseId: BENCH,
        position: 0,
        kind: 'warmup',
        weightKg: 20,
        reps: 8,
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: clock.toISOString(),
      })
    }
    expect(await plans.upNext()).toMatchObject({ day: pull, again: { done: 0 } })
  })

  it('adds a cardio exercise as one set and a hold with the usual sets', async () => {
    const plan = await plans.create('Conditioning', 'Day 1')
    const day = (await plans.upNext())?.day
    if (day === undefined) throw new Error('No day')
    const stairs = await plans.addItem(day.id, '00000000-0000-7000-8000-000000000164')
    const plank = await plans.addItem(day.id, '00000000-0000-7000-8000-000000000158')
    expect(plan.id).toBe(stairs.planId)
    expect(stairs.targetSets).toBe(1)
    expect(plank.targetSets).toBe(3)
  })

  it('offers nothing for a plan without days', async () => {
    const plan = await plans.create('Push Pull Legs', 'Push')
    const day = (await plans.load(plan.id))?.days[0]?.day
    await repos.planDays.remove(day?.id ?? '')
    expect(await plans.upNext()).toBeNull()
  })

  it('makes the first plan active with its first day, and not later ones', async () => {
    const first = await plans.create('Push Pull Legs', 'Day 1')
    clock = new Date(clock.getTime() + 1000)
    const second = await plans.create('Upper Lower', 'Day 1')
    const summaries = await plans.list()
    expect(summaries.map(({ plan, active }) => [plan.id, active])).toEqual([
      [first.id, true],
      [second.id, false],
    ])
    expect(summaries[0]?.days.map((day) => [day.name, day.position])).toEqual([['Day 1', 0]])
  })

  it('appends days and items in order, with the default sets and rep range', async () => {
    const plan = await plans.create('Push Pull Legs', 'Push')
    const pull = await plans.addDay(plan.id, 'Pull')
    const row = await plans.addItem(pull.id, BENCH)
    const second = await plans.addItem(pull.id, SQUAT)
    expect(row).toMatchObject({
      planId: plan.id,
      position: 0,
      targetSets: 3,
      repsMin: 8,
      repsMax: 12,
      restS: null,
    })
    expect(second.position).toBe(1)

    const state = await plans.load(plan.id)
    expect(state?.active).toBe(true)
    expect(state?.days.map(({ day }) => day.name)).toEqual(['Push', 'Pull'])
    expect(state?.days[1]?.items.map((item) => item.exerciseId)).toEqual([BENCH, SQUAT])
  })

  it('links items into a superset that a workout from the day copies', async () => {
    const plan = await plans.create('Upper Lower', 'Upper')
    const day = (await plans.load(plan.id))?.days[0]?.day
    const bench = await plans.addItem(day?.id ?? '', BENCH)
    await plans.addItem(day?.id ?? '', SQUAT)
    await plans.linkWithNext(bench.id, true)
    const groups = async () =>
      (await plans.load(plan.id))?.days[0]?.items.map((item) => item.supersetGroup)
    expect(await groups()).toEqual([0, 0])

    const session = createWorkoutSession(db, repos, () => clock)
    await session.startFromPlanDay(day?.id ?? '', 'Asia/Kuala_Lumpur')
    const active = await loadActive(session)
    expect(active?.slots.map(({ slot }) => slot.supersetGroup)).toEqual([0, 0])

    await plans.linkWithNext(bench.id, false)
    expect(await groups()).toEqual([null, null])
  })

  it('gives a new superset one rest and one number of rounds, and changes them together', async () => {
    const plan = await plans.create('Full body', 'A')
    const day = (await plans.load(plan.id))?.days[0]?.day
    const bench = await plans.addItem(day?.id ?? '', BENCH)
    const squat = await plans.addItem(day?.id ?? '', SQUAT)
    await repos.planItems.update(bench.id, { restS: 60, targetSets: 5 })
    await repos.planItems.update(squat.id, { restS: 90 })
    const values = async () =>
      (await plans.load(plan.id))?.days[0]?.items.map(({ restS, targetSets }) => [
        restS,
        targetSets,
      ])

    await plans.linkWithNext(bench.id, true)
    expect(await values()).toEqual([
      [90, 5],
      [90, 5],
    ])
    await plans.updateSuperset(squat.id, { restS: 120, targetSets: 4 })
    expect(await values()).toEqual([
      [120, 4],
      [120, 4],
    ])
    await plans.linkWithNext(bench.id, false)
    await plans.updateSuperset(squat.id, { restS: 45 })
    expect(await values()).toEqual([
      [120, 4],
      [45, 4],
    ])
  })

  it('applies suggested rests once and puts them back, except one edited since', async () => {
    const plan = await plans.create('Push Pull Legs', 'Push')
    const day = (await plans.load(plan.id))?.days[0]?.day
    const bench = await plans.addItem(day?.id ?? '', BENCH)
    const squat = await plans.addItem(day?.id ?? '', SQUAT)
    await repos.planItems.update(bench.id, { restS: 60 })
    await repos.planItems.update(squat.id, { restS: 90 })
    const changes = [
      { itemId: bench.id, fromS: 60, toS: 105 },
      { itemId: squat.id, fromS: 90, toS: 135 },
    ]
    const rests = async () => [
      (await repos.planItems.get(bench.id))?.restS,
      (await repos.planItems.get(squat.id))?.restS,
    ]

    // A quick second tap finds the rests already changed.
    const [applied, again] = await Promise.all([
      plans.applyRests(changes),
      plans.applyRests(changes),
    ])
    expect(applied).toHaveLength(2)
    expect(again).toEqual([])
    expect(await rests()).toEqual([105, 135])

    await repos.planItems.update(squat.id, { restS: 150 })
    await plans.undoRests(applied)
    expect(await rests()).toEqual([60, 150])
  })

  it('applies suggested sets once, never to a superset, and puts them back', async () => {
    const plan = await plans.create('Push Pull Legs', 'Push')
    const dayId = (await plans.load(plan.id))?.days[0]?.day.id ?? ''
    const bench = await plans.addItem(dayId, BENCH)
    const squat = await plans.addItem(dayId, SQUAT)
    const changes = [
      { itemId: bench.id, fromSets: 3, toSets: 5 },
      { itemId: squat.id, fromSets: 3, toSets: 4 },
    ]
    const sets = async () => [
      (await repos.planItems.get(bench.id))?.targetSets,
      (await repos.planItems.get(squat.id))?.targetSets,
    ]

    // A quick second tap finds the sets already changed.
    const [applied, again] = await Promise.all([plans.applySets(changes), plans.applySets(changes)])
    expect(applied).toEqual(changes)
    expect(again).toEqual([])
    expect(await sets()).toEqual([5, 4])

    // The squat was edited since, so undo leaves it.
    await repos.planItems.update(squat.id, { targetSets: 6 })
    await plans.undoSets(applied)
    expect(await sets()).toEqual([3, 6])

    // Joined into a superset after the card was drawn.
    await repos.planItems.update(squat.id, { targetSets: 3 })
    await plans.linkWithNext(bench.id, true)
    expect(await plans.applySets(changes)).toEqual([])
    expect(await sets()).toEqual([3, 3])
  })

  it('gives an item without its own rest back its exercise’s default on undo', async () => {
    const plan = await plans.create('Push Pull Legs', 'Push')
    const day = (await plans.load(plan.id))?.days[0]?.day
    const bench = await plans.addItem(day?.id ?? '', BENCH)
    const fromS = BUILT_IN_EXERCISES.find(({ id }) => id === BENCH)?.defaultRestS ?? 0

    const applied = await plans.applyRests([{ itemId: bench.id, fromS, toS: fromS + 30 }])
    expect((await repos.planItems.get(bench.id))?.restS).toBe(fromS + 30)
    await plans.undoRests(applied)
    expect((await repos.planItems.get(bench.id))?.restS).toBeNull()
  })

  it('moves an exercise within its day', async () => {
    const plan = await plans.create('Full body', 'A')
    const day = (await plans.load(plan.id))?.days[0]?.day
    const bench = await plans.addItem(day?.id ?? '', BENCH)
    await plans.addItem(day?.id ?? '', SQUAT)
    await plans.moveItem(bench.id, 1)
    const items = (await plans.load(plan.id))?.days[0]?.items
    expect(items?.map((item) => item.exerciseId)).toEqual([SQUAT, BENCH])
  })

  it('moves a day in the rotation, and the next day follows the new order', async () => {
    const plan = await plans.create('Push Pull Legs', 'Push')
    const push = (await plans.load(plan.id))?.days[0]?.day
    await plans.addDay(plan.id, 'Pull')
    const legs = await plans.addDay(plan.id, 'Legs')
    await finishedWorkout(push?.id ?? '')
    expect((await plans.upNext())?.day.name).toBe('Pull')

    await plans.moveDay(legs.id, -1)
    const days = (await plans.load(plan.id))?.days
    expect(days?.map(({ day }) => day.name)).toEqual(['Push', 'Legs', 'Pull'])
    expect((await plans.upNext())?.day.name).toBe('Legs')
  })

  it('leaves deleted days and items out, and loads a deleted plan as null', async () => {
    const plan = await plans.create('Push Pull Legs', 'Push')
    const pull = await plans.addDay(plan.id, 'Pull')
    const row = await plans.addItem(pull.id, BENCH)
    await plans.addItem(pull.id, SQUAT)
    await repos.planItems.remove(row.id)
    const push = (await plans.load(plan.id))?.days[0]?.day
    if (push === undefined) throw new Error('No first day')
    await repos.planDays.remove(push.id)

    const state = await plans.load(plan.id)
    expect(state?.days.map(({ day }) => day.name)).toEqual(['Pull'])
    expect(state?.days[0]?.items.map((item) => item.exerciseId)).toEqual([SQUAT])

    await repos.plans.remove(plan.id)
    expect(await plans.load(plan.id)).toBeNull()
    expect(await plans.list()).toEqual([])
  })

  it('saves a finished workout as the last day of the active plan', async () => {
    const workout = await finishedWorkout('01960000-0000-7000-8000-0000000000d9')
    const slot = await repos.workoutExercises.create({
      workoutId: workout.id,
      exerciseId: BENCH,
      position: 0,
      supersetGroup: null,
      note: null,
      repsMin: null,
      repsMax: null,
      restS: null,
      planNote: null,
    })
    for (const reps of [10, 8]) {
      await repos.workoutSets.create({
        workoutExerciseId: slot.id,
        workoutId: workout.id,
        exerciseId: BENCH,
        position: reps,
        kind: 'working',
        weightKg: 60,
        reps,
        rpe: null,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
        completedAt: workout.startedAt,
      })
    }
    const names = { plan: 'My plan', day: (n: number) => `Day ${String(n)}` }

    // Without an active plan, a new one is made and becomes active.
    const first = await plans.saveWorkoutAsDay(workout.id, names)
    const plan = await plans.activePlan()
    expect(plan?.name).toBe('My plan')
    expect(first).toMatchObject({ planId: plan?.id, name: 'Day 1', position: 0 })

    const second = await plans.saveWorkoutAsDay(workout.id, names)
    expect(second).toMatchObject({ planId: plan?.id, name: 'Day 2', position: 1 })
    const state = await plans.load(plan?.id ?? '')
    expect(state?.days[1]?.items).toMatchObject([
      { exerciseId: BENCH, targetSets: 2, repsMin: 8, repsMax: 10, restS: null },
    ])
  })
})
