import type { Transaction } from 'dexie'

import {
  type Exercise,
  type ExerciseUnit,
  isLive,
  type PlanItem,
  sharedValueChanges,
  type SyncedTableName,
  weightUnitSchema,
  type WorkoutExercise,
} from '@gainframe/shared'

import { parseSession } from './auth-session'
import { restResolver } from './exercise-rest'
import { newId } from './id'
import type { DeviceSetting, OutboxEntry } from './schema'
import { nextUpdatedAt } from './updated-at'

// The upgrades of the device database (db/schema.ts) that move data between
// rows or tables. Each one reads the rows as its version stored them, so it is
// never changed once released.

// Version 17. Each `weightUnit:<exerciseId>` setting becomes an `exerciseUnits`
// row with an outbox entry, so the next backup carries the choice to the account.
// Only pounds was stored; kg was the absence of a setting.
export async function moveWeightUnitsToRows(tx: Transaction): Promise<void> {
  const prefix = 'weightUnit:'
  const settings = tx.table<{ key: string; value: string }, string>('settings')
  const at = new Date()
  for (const { key, value } of await settings.where('key').startsWith(prefix).toArray()) {
    const unit = weightUnitSchema.safeParse(value)
    const exerciseId = key.slice(prefix.length)
    if (unit.success && unit.data === 'lb') {
      const row: ExerciseUnit = {
        id: newId(at.getTime()),
        userId: null,
        createdAt: at.toISOString(),
        updatedAt: at.toISOString(),
        deletedAt: null,
        exerciseId,
        weightUnit: unit.data,
      }
      await tx.table('exerciseUnits').add(row)
      await tx.table('outbox').add({ table: 'exerciseUnits', rowId: row.id })
    }
    await settings.delete(key)
  }
}

// Version 16. Every plan gains `activatedAt`, null except on the plan the
// removed setting named, which is changed like any edit: a later `updatedAt`
// and an outbox entry, so the next backup carries the choice to the account.
export async function moveActivePlanToPlans(tx: Transaction): Promise<void> {
  const settings = tx.table<{ key: string; value: string }, string>('settings')
  const plans = tx.table<StoredRow, string>('plans')
  const activeId = (await settings.get('activePlanId'))?.value
  await plans.toCollection().modify((plan) => {
    plan.activatedAt ??= null
  })
  const active = activeId === undefined ? undefined : await plans.get(activeId)
  if (active?.deletedAt === null) {
    const at = new Date()
    await plans.update(active.id, {
      activatedAt: at.toISOString(),
      updatedAt: nextUpdatedAt(text(active, 'updatedAt'), at),
    })
    await tx.table('outbox').add({ table: 'plans', rowId: active.id })
  }
  await settings.delete('activePlanId')
}

// Version 13. A push now sets `userId` on each row the account accepted
// (db/sync.ts). Rows a signed-in device pushed before that kept null: on such a
// device, every row with no change waiting is in the account. A row the server
// refused for good also has none and is labelled too; it stays on the device as
// before. A signed-out device has nothing to adopt.
// The upgrade names the synced tables of version 13 itself: a table added in a
// later version is not part of this step's transaction.
const V13_SYNCED_TABLES = [
  'exercises',
  'plans',
  'planDays',
  'planItems',
  'workouts',
  'workoutExercises',
  'workoutSets',
  'meals',
  'mealItems',
  'profiles',
  'bodyMetrics',
] as const satisfies readonly SyncedTableName[]

export async function adoptBackedUpRows(tx: Transaction): Promise<void> {
  const session = parseSession(await tx.table<DeviceSetting, string>('settings').get('authSession'))
  if (session === null) return
  const waiting = new Set(
    (await tx.table<OutboxEntry, number>('outbox').toArray()).map(
      (entry) => `${entry.table} ${entry.rowId}`,
    ),
  )
  for (const table of V13_SYNCED_TABLES) {
    await tx
      .table<{ id: string; userId: string | null }, string>(table)
      .filter((row) => row.userId === null && !waiting.has(`${table} ${row.id}`))
      .modify({ userId: session.userId })
  }
}

type StoredRow = Record<string, unknown> & { id: string }

function text(row: StoredRow, key: string): string {
  const value = row[key]
  if (typeof value !== 'string') throw new Error(`Row ${row.id} has no ${key}`)
  return value
}

// Version 3 sets point at their workout and exercise only. One slot is created
// per (workout, exercise) pair, ordered by the pair's first set; a slot whose
// sets are all deleted is deleted too. New slots and changed sets get outbox
// entries, since the sync engine (M2-05) must push them.
export async function moveSetsIntoSlots(tx: Transaction): Promise<void> {
  const nowMs = Date.now()
  const at = new Date(nowMs).toISOString()
  const setTable = tx.table<StoredRow, string>('workoutSets')
  const sets = (await setTable.toArray()).toSorted(
    (a, b) => Number(a.position) - Number(b.position),
  )
  const groups = new Map<string, StoredRow[]>()
  for (const set of sets) {
    const key = `${text(set, 'workoutId')} ${text(set, 'exerciseId')}`
    groups.set(key, [...(groups.get(key) ?? []), set])
  }
  const nextPosition = new Map<string, number>()
  for (const group of groups.values()) {
    const [first] = group
    if (first === undefined) continue
    const workoutId = text(first, 'workoutId')
    const position = nextPosition.get(workoutId) ?? 0
    nextPosition.set(workoutId, position + 1)
    const live = group.some((set) => set.deletedAt === null)
    const slot: Omit<WorkoutExercise, 'repsMin' | 'repsMax' | 'restS' | 'planNote'> = {
      id: newId(nowMs),
      userId: null,
      createdAt: at,
      updatedAt: at,
      deletedAt: live ? null : at,
      workoutId,
      exerciseId: text(first, 'exerciseId'),
      position,
      supersetGroup: typeof first.supersetGroup === 'number' ? first.supersetGroup : null,
      note: null,
    }
    await tx.table('workoutExercises').add(slot)
    await tx.table('outbox').add({ table: 'workoutExercises', rowId: slot.id })
    for (const set of group) {
      const moved: StoredRow = {
        ...set,
        workoutExerciseId: slot.id,
        updatedAt: nextUpdatedAt(text(set, 'updatedAt'), new Date(nowMs)),
      }
      delete moved.supersetGroup
      await setTable.put(moved)
      await tx.table('outbox').add({ table: 'workoutSets', rowId: set.id })
    }
  }
}

// Version 8 lets the members of a superset differ; the workout took the last
// member's rest. Version 9 gives every member of each superset the longest
// rest of its members, and in a plan the most sets, which a workout already
// did in rounds. Changed rows get outbox entries, since sync must push them.
export async function shareSupersetValues(tx: Transaction): Promise<void> {
  const now = new Date()
  const restOf = await restResolver(tx.table<Exercise, string>('exercises'))
  const restOfRow = (row: { restS: number | null }) => row.restS

  const items = await tx.table<PlanItem, string>('planItems').filter(isLive).toArray()
  for (const day of Map.groupBy(items, (item) => item.planDayId).values()) {
    const changes = new Map<string, Partial<PlanItem>>()
    for (const { id, value } of sharedValueChanges(day, restOf, restOfRow)) {
      changes.set(id, { restS: value })
    }
    const sets = (item: PlanItem) => item.targetSets
    for (const { id, value } of sharedValueChanges(day, sets, sets)) {
      changes.set(id, { ...changes.get(id), targetSets: value })
    }
    for (const item of day) {
      const change = changes.get(item.id)
      if (change === undefined) continue
      await tx.table('planItems').update(item.id, {
        ...change,
        updatedAt: nextUpdatedAt(item.updatedAt, now),
      })
      await tx.table('outbox').add({ table: 'planItems', rowId: item.id })
    }
  }

  const slots = await tx.table<WorkoutExercise, string>('workoutExercises').filter(isLive).toArray()
  for (const workout of Map.groupBy(slots, (slot) => slot.workoutId).values()) {
    for (const { id, value } of sharedValueChanges(workout, restOf, restOfRow)) {
      const slot = workout.find((other) => other.id === id)
      if (slot === undefined) continue
      await tx.table('workoutExercises').update(id, {
        restS: value,
        updatedAt: nextUpdatedAt(slot.updatedAt, now),
      })
      await tx.table('outbox').add({ table: 'workoutExercises', rowId: id })
    }
  }
}
