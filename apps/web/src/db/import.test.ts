import { BUILT_IN_EXERCISES, localDateSchema } from '@gainframe/shared'
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { exportData } from './export'
import { checkImport, type ExportFile, importData } from './import'
import { createRepositories } from './repositories'
import { GainframeDb } from './schema'

let source: GainframeDb
let target: GainframeDb
let clock: Date

const date = (text: string) => localDateSchema.parse(text)

const open = (name: string) => new GainframeDb(name, { indexedDB: new IDBFactory(), IDBKeyRange })

beforeEach(() => {
  source = open('source')
  target = open('target')
  clock = new Date('2026-11-27T03:00:00.000Z')
})

afterEach(() => {
  source.close()
  target.close()
})

const now = () => clock

const AT = '2026-11-27T03:00:00.000Z'

const row = (n: number) => ({
  id: `01960000-0000-7000-8000-0000000000e${String(n)}`,
  userId: null,
  createdAt: AT,
  updatedAt: AT,
  deletedAt: null,
})

async function seed(db: GainframeDb) {
  const repos = createRepositories(db, now)
  const exercise = await repos.exercises.create({
    nameZh: '上斜哑铃卧推',
    nameEn: null,
    muscle: 'chest',
    secondaryMuscles: [],
    equipment: 'dumbbell',
    defaultRestS: 120,
    cues: null,
    logType: 'weight_reps',
  })
  const plan = await repos.plans.create({ name: 'PPL', activatedAt: clock.toISOString() })
  await repos.exerciseUnits.create({ exerciseId: exercise.id, weightUnit: 'lb' })
  await repos.weightSteps.create({ equipment: 'dumbbell', weightUnit: 'kg', step: 2.5 })
  return { repos, exercise, plan }
}

async function exportText(db: GainframeDb) {
  return JSON.stringify(await exportData(db, 'abc1234', '2026-11-27T03:05:00.000Z'))
}

async function readyFile(text: string): Promise<ExportFile> {
  const check = await checkImport(target, text)
  if (check.status !== 'ready') throw new Error(`file not ready: ${check.status}`)
  return check.preview.file
}

describe('checkImport', () => {
  it('counts what the file holds and what it would change', async () => {
    await seed(source)
    const check = await checkImport(target, await exportText(source))
    expect(check).toMatchObject({
      status: 'ready',
      preview: { workouts: 0, plans: 1, exercises: 1, meals: 0, weighIns: 0, changes: 4 },
    })
  })

  it('reads a file exported before the weight steps', async () => {
    await seed(source)
    const data = await exportData(source, 'abc1234', '2026-11-27T03:05:00.000Z')
    const tables = Object.entries(data.tables).filter(([name]) => name !== 'weightSteps')
    const text = JSON.stringify({ ...data, tables: Object.fromEntries(tables) })
    expect(await checkImport(target, text)).toMatchObject({
      status: 'ready',
      preview: { changes: 3 },
    })
  })

  it('reads a file exported before the dismissals, and imports a dismissal from a newer one', async () => {
    const { repos } = await seed(source)
    const data = await exportData(source, 'abc1234', '2026-11-27T03:05:00.000Z')
    const tables = Object.entries(data.tables).filter(([name]) => name !== 'dismissals')
    const text = JSON.stringify({ ...data, tables: Object.fromEntries(tables) })
    expect(await checkImport(target, text)).toMatchObject({
      status: 'ready',
      preview: { changes: 4 },
    })

    await repos.dismissals.create({
      card: 'lowMuscle',
      exerciseId: null,
      localDate: date('2026-11-27'),
    })
    // Written before a dismissal could name an exercise (database version 32).
    const older = (await exportText(source)).replace(/"exerciseId":\s*null,?/, '')
    expect(await importData(target, await readyFile(older))).toBe(5)
    expect(await target.dismissals.count()).toBe(1)
  })

  it('reads a profile exported before version 19 as having no time zone or energy target time', async () => {
    await createRepositories(source, now).profiles.create({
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
    })
    const data = await exportData(source, 'abc1234', '2026-11-27T03:05:00.000Z')
    const profiles = data.tables.profiles.map((profile) =>
      Object.fromEntries(
        Object.entries(profile).filter(([key]) => key !== 'timeZone' && key !== 'kcalTargetSetAt'),
      ),
    )
    const text = JSON.stringify({ ...data, tables: { ...data.tables, profiles } })
    expect((await readyFile(text)).tables.profiles.rows).toEqual([
      expect.objectContaining({ timeZone: null, kcalTargetSetAt: null }),
    ])
  })

  it('reads an exercise exported before version 25 as having no cues', async () => {
    await seed(source)
    const data = await exportData(source, 'abc1234', '2026-11-27T03:05:00.000Z')
    const exercises = data.tables.exercises.map((exercise) =>
      Object.fromEntries(Object.entries(exercise).filter(([key]) => key !== 'cues')),
    )
    const text = JSON.stringify({ ...data, tables: { ...data.tables, exercises } })
    expect((await readyFile(text)).tables.exercises.rows).toEqual([
      expect.objectContaining({ nameZh: '上斜哑铃卧推', cues: null }),
    ])
  })

  it('reads exercises and sets exported before version 26 as weight and reps', async () => {
    const { exercise } = await seed(source)
    const data = await exportData(source, 'abc1234', '2026-11-27T03:05:00.000Z')
    const at = '2026-11-27T03:00:00.000Z'
    const oldSet = {
      id: '01960000-0000-7000-8000-0000000000f1',
      userId: null,
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
      workoutExerciseId: '01960000-0000-7000-8000-0000000000f2',
      workoutId: '01960000-0000-7000-8000-0000000000f3',
      exerciseId: exercise.id,
      position: 0,
      kind: 'working',
      weightKg: 20,
      reps: 10,
      rpe: null,
      completedAt: at,
    }
    const oldExercise = Object.fromEntries(
      Object.entries(exercise).filter(([key]) => key !== 'logType'),
    )
    const text = JSON.stringify({
      ...data,
      tables: { ...data.tables, exercises: [oldExercise], workoutSets: [oldSet] },
    })
    const tables = (await readyFile(text)).tables
    expect(tables.exercises.rows).toEqual([{ ...exercise, logType: 'weight_reps' }])
    expect(tables.workoutSets.rows).toEqual([
      {
        ...oldSet,
        durationS: null,
        distanceM: null,
        level: null,
        energyKcal: null,
        avgHeartRateBpm: null,
        inclinePct: null,
        floors: null,
      },
    ])
  })

  it('brings the goal weight back, and reads a file from before version 35 without one', async () => {
    const goal = { ...row(1), goalKg: 70, startKg: 64.1 }
    await source.weightGoals.add(goal)
    const data = await exportData(source, 'abc1234', '2026-12-28T03:05:00.000Z')
    await importData(target, await readyFile(JSON.stringify(data)))
    expect(await target.weightGoals.toArray()).toEqual([goal])

    const older = Object.fromEntries(
      Object.entries(data.tables).filter(([table]) => table !== 'weightGoals'),
    )
    const file = await readyFile(JSON.stringify({ ...data, tables: older }))
    expect(file.tables.weightGoals.rows).toEqual([])
  })

  it('refuses a file that is not a Gainframe export', async () => {
    expect(await checkImport(target, 'not json')).toEqual({ status: 'notExport' })
    expect(await checkImport(target, '{"format":"other"}')).toEqual({ status: 'notExport' })
  })

  it('refuses a file from a newer database version', async () => {
    const text = (await exportText(source)).replace(
      `"databaseVersion":${String(target.verno)}`,
      `"databaseVersion":${String(target.verno + 1)}`,
    )
    expect(await checkImport(target, text)).toEqual({ status: 'newerApp' })
  })

  it('leaves out a row that fails its schema, with its table and field, and reads the rest', async () => {
    const { plan } = await seed(source)
    const text = (await exportText(source)).replace('"name":"PPL"', '"name":7')
    const check = await checkImport(target, text)
    expect(check).toMatchObject({
      status: 'ready',
      preview: {
        plans: 0,
        exercises: 1,
        changes: 3,
        leftOut: [{ table: 'plans', count: 1 }],
        issues: ['plans.name'],
      },
    })
    expect(await importData(target, await readyFile(text))).toBe(3)
    expect(await target.plans.get(plan.id)).toBeUndefined()
  })

  it('leaves out what belongs to an unreadable row, unless the device holds that row', async () => {
    const { exercise } = await seed(source)
    const workout = {
      ...row(1),
      planDayId: null,
      startedAt: AT,
      endedAt: AT,
      localDate: 'bad',
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }
    const slot = (n: number, workoutId: string, exerciseId: string) => ({
      ...row(n),
      workoutId,
      exerciseId,
      position: 0,
      supersetGroup: null,
      restS: null,
      planNote: null,
      repsMin: null,
      repsMax: null,
      note: null,
    })
    const set = (n: number, parent: ReturnType<typeof slot>) => ({
      ...row(n),
      workoutExerciseId: parent.id,
      workoutId: parent.workoutId,
      exerciseId: parent.exerciseId,
      position: 0,
      kind: 'working',
      weightKg: 20,
      reps: 10,
      rpe: null,
      completedAt: AT,
      durationS: null,
      distanceM: null,
      level: null,
      energyKcal: null,
      avgHeartRateBpm: null,
      inclinePct: null,
      floors: null,
    })
    const builtIn = BUILT_IN_EXERCISES[0]?.id ?? ''
    const good = { ...workout, ...row(2), localDate: '2026-11-27' }
    const lost = slot(3, workout.id, builtIn)
    const kept = slot(4, good.id, builtIn)
    const custom = slot(5, good.id, exercise.id)
    const data = await exportData(source, 'abc1234', AT)
    const file = (exercises: unknown[]) =>
      JSON.stringify({
        ...data,
        tables: {
          ...data.tables,
          exercises,
          workouts: [workout, good],
          workoutExercises: [lost, kept, custom],
          workoutSets: [set(6, lost), set(7, kept), set(8, custom)],
        },
      })

    expect(await checkImport(target, file([exercise]))).toMatchObject({
      preview: {
        workouts: 1,
        leftOut: [
          { table: 'workouts', count: 1 },
          { table: 'workoutExercises', count: 1 },
          { table: 'workoutSets', count: 1 },
        ],
      },
    })

    // An unreadable exercise takes its sets and settings, not those of a built-in one.
    const broken = file([{ ...exercise, muscle: 'none' }])
    const leftOut = [
      { table: 'exercises', count: 1 },
      { table: 'workouts', count: 1 },
      { table: 'workoutExercises', count: 2 },
      { table: 'workoutSets', count: 2 },
      { table: 'exerciseUnits', count: 1 },
    ]
    expect(await checkImport(target, broken)).toMatchObject({ preview: { leftOut } })
    await target.exercises.put(exercise)
    expect(await checkImport(target, broken)).toMatchObject({
      preview: {
        leftOut: [
          { table: 'exercises', count: 1 },
          { table: 'workouts', count: 1 },
          { table: 'workoutExercises', count: 1 },
          { table: 'workoutSets', count: 1 },
        ],
      },
    })
  })

  it('refuses a damaged export, and one without a readable row', async () => {
    await createRepositories(source, now).plans.create({ name: 'PPL', activatedAt: null })
    const text = await exportText(source)
    expect(await checkImport(target, text.replace('"name":"PPL"', '"name":7'))).toEqual({
      status: 'invalid',
    })
    expect(await checkImport(target, text.replace('"workouts":[]', '"workouts":null'))).toEqual({
      status: 'invalid',
    })
  })
})

describe('importData', () => {
  it('copies every row with its ID and queues it for backup, exercises first', async () => {
    const { exercise, plan } = await seed(source)
    const text = await exportText(source)

    expect(await importData(target, await readyFile(text))).toBe(4)

    expect(await target.exercises.get(exercise.id)).toEqual(exercise)
    expect(await target.plans.get(plan.id)).toEqual(plan)
    const outbox = await target.outbox.orderBy('seq').toArray()
    expect(outbox.map((entry) => entry.table)).toEqual([
      'exercises',
      'plans',
      'exerciseUnits',
      'weightSteps',
    ])
  })

  it('files rows under no account, so the next push sends them to the signed-in one', async () => {
    const { exercise } = await seed(source)
    await source.exercises.update(exercise.id, { userId: 'dev-account' })

    await importData(target, await readyFile(await exportText(source)))

    expect((await target.exercises.get(exercise.id))?.userId).toBeNull()
  })

  it('keeps the newer version of a row on either side and leaves rows only on the device', async () => {
    const { repos, exercise, plan } = await seed(source)
    await target.exercises.put(exercise)
    await target.plans.put(plan)
    const own = await createRepositories(target, now).exercises.create({
      nameZh: '哑铃飞鸟',
      nameEn: null,
      muscle: 'chest',
      secondaryMuscles: [],
      equipment: 'dumbbell',
      defaultRestS: 90,
      cues: null,
      logType: 'weight_reps',
    })
    clock = new Date('2026-11-27T04:00:00.000Z')
    const renamedInFile = await repos.plans.update(plan.id, { name: 'Push Pull Legs' })
    const renamedOnDevice = await createRepositories(target, now).exercises.update(exercise.id, {
      nameZh: '上斜卧推',
    })
    await target.outbox.clear()

    expect(await importData(target, await readyFile(await exportText(source)))).toBe(3)

    expect(await target.plans.get(plan.id)).toEqual({ ...renamedInFile, userId: null })
    expect(await target.exercises.get(exercise.id)).toEqual(renamedOnDevice)
    expect(await target.exercises.get(own.id)).toEqual(own)
  })

  it('changes nothing when the same file is imported twice', async () => {
    await seed(source)
    const text = await exportText(source)
    await importData(target, await readyFile(text))

    const again = await checkImport(target, text)
    expect(again).toMatchObject({ status: 'ready', preview: { changes: 0 } })
    expect(await importData(target, await readyFile(text))).toBe(0)
    expect(await target.outbox.count()).toBe(4)
  })

  it('reads deleted rows as deleted', async () => {
    const { repos, exercise } = await seed(source)
    await repos.exercises.remove(exercise.id)

    await importData(target, await readyFile(await exportText(source)))

    expect((await target.exercises.get(exercise.id))?.deletedAt).not.toBeNull()
  })
})
