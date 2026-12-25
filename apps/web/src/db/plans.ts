import {
  activePlanOf,
  BUILT_IN_EXERCISES,
  cutShort,
  exerciseLogType,
  domainConfig,
  latestPlanWorkout,
  linkWithNext,
  type LocalDate,
  type Locale,
  moveItem,
  movePlanDay,
  nextPlanDay,
  type Plan,
  type PlanDay,
  type PlanItem,
  type PlannedSets,
  planItemsFromWorkout,
  type PlanRestChange,
  type PlanSetChange,
  type PlanTemplate,
  sharedValueChanges,
  supersetMembers,
  supersetValue,
  unlinkFromNext,
} from '@gainframe/shared'

import { restResolver } from './exercise-rest'
import { nextUpdatedAt, type Repositories } from './repositories'
import type { GainframeDb } from './schema'

const builtInsById = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))

export interface PlanDayState {
  day: PlanDay
  items: PlanItem[]
}

// A plan as the editor shows it: its live days in rotation order, each with its
// live items in order.
export interface PlanState {
  plan: Plan
  active: boolean
  days: PlanDayState[]
}

// The active plan's next day, as the Workout tab offers it: `n` counts from 1
// in `days`, the plan's days in rotation order.
export interface UpNext {
  plan: Plan
  day: PlanDay
  n: number
  days: PlanDay[]
  items: PlanItem[]
  // The planned sets of the plan's latest workout when it was cut short, so
  // that `day` is offered again; else null.
  again: PlannedSets | null
}

// A plan as the plan list shows it.
export interface PlanSummary {
  plan: Plan
  active: boolean
  days: PlanDay[]
}

// An item's own rest before `applyRests` and the one it wrote, to undo it.
export interface AppliedRest {
  itemId: string
  before: number | null
  toS: number
}

const live = (row: { deletedAt: string | null }) => row.deletedAt === null
const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position

function nextPosition(rows: readonly { position: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.position + 1), 0)
}

// Plans, their days and items, the active plan and the day it offers next.
// The active plan is the live plan with the latest `activatedAt`
// (`activePlanOf`), a synced field, so the choice survives a cleared device and
// reaches the account's other devices. The reads run inside
// `useLiveQuery`, which only sees the tables a query reads while Dexie can track
// its async context: they call Dexie directly and never await another async
// helper first, which lost that context and left the editor stale (L-026).
export function createPlanStore(
  db: GainframeDb,
  repos: Repositories,
  now: () => Date = () => new Date(),
) {
  async function activePlan(): Promise<Plan | undefined> {
    return activePlanOf(await db.plans.toArray())
  }

  // The live items of the day an item belongs to.
  async function dayItemsOf(itemId: string): Promise<PlanItem[]> {
    const item = await repos.planItems.get(itemId)
    if (item === undefined) throw new Error(`No plan item ${itemId}`)
    return db.planItems
      .where('planDayId')
      .equals(item.planDayId)
      .filter((other) => other.deletedAt === null)
      .toArray()
  }

  return {
    // Undefined when no plan is active or the active plan has been deleted.
    activePlan,

    // Makes a plan the active one. Its `activatedAt` always passes the current
    // active plan's, even when the device clock has gone back.
    async setActivePlan(planId: string): Promise<void> {
      await db.transaction('rw', db.plans, db.outbox, async () => {
        const current = await activePlan()
        const activatedAt = current?.activatedAt
        const at = activatedAt == null ? now().toISOString() : nextUpdatedAt(activatedAt, now())
        await repos.plans.update(planId, { activatedAt: at })
      })
    },

    // Every plan, oldest first.
    async list(): Promise<PlanSummary[]> {
      const plans = await db.plans.filter(live).toArray()
      const days = await db.planDays.filter(live).toArray()
      const active = activePlanOf(plans)
      return plans
        .toSorted((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((plan) => ({
          plan,
          active: plan.id === active?.id,
          days: days.filter((day) => day.planId === plan.id).toSorted(byPosition),
        }))
    },

    // Null when the plan does not exist or has been deleted.
    async load(planId: string): Promise<PlanState | null> {
      const plan = await db.plans.get(planId)
      const days = await db.planDays.where('planId').equals(planId).filter(live).toArray()
      const items = await db.planItems.where('planId').equals(planId).filter(live).toArray()
      const active = activePlanOf(await db.plans.toArray())
      if (plan?.deletedAt !== null) return null
      return {
        plan,
        active: active?.id === planId,
        days: days.toSorted(byPosition).map((day) => ({
          day,
          items: items.filter((item) => item.planDayId === day.id).toSorted(byPosition),
        })),
      }
    },

    // A new plan with its first day. The first plan a user makes becomes active.
    async create(name: string, firstDayName: string): Promise<Plan> {
      return db.transaction('rw', db.plans, db.planDays, db.outbox, async () => {
        const first = (await activePlan()) === undefined
        const plan = await repos.plans.create({
          name,
          activatedAt: first ? now().toISOString() : null,
        })
        await repos.planDays.create({ planId: plan.id, name: firstDayName, position: 0 })
        return plan
      })
    },

    // Copies a ready-made template into a new plan, named in the app's
    // language, and makes it the active one.
    async createFromTemplate(template: PlanTemplate, locale: Locale): Promise<Plan> {
      const tables = [db.plans, db.planDays, db.planItems, db.outbox]
      return db.transaction('rw', tables, async () => {
        const activatedAt = (await activePlan())?.activatedAt
        const plan = await repos.plans.create({
          name: locale === 'zh' ? template.nameZh : template.nameEn,
          activatedAt:
            activatedAt == null ? now().toISOString() : nextUpdatedAt(activatedAt, now()),
        })
        for (const [dayIndex, day] of template.days.entries()) {
          const planDay = await repos.planDays.create({
            planId: plan.id,
            name: locale === 'zh' ? day.nameZh : day.nameEn,
            position: dayIndex,
          })
          for (const [position, item] of day.items.entries()) {
            await repos.planItems.create({
              ...item,
              planId: plan.id,
              planDayId: planDay.id,
              position,
              supersetGroup: null,
              restS: null,
              note: null,
            })
          }
        }
        return plan
      })
    },

    // Appends a day to the plan's rotation.
    async addDay(planId: string, name: string): Promise<PlanDay> {
      return db.transaction('rw', db.planDays, db.outbox, async () => {
        const days = await db.planDays.where('planId').equals(planId).toArray()
        return repos.planDays.create({ planId, name, position: nextPosition(days) })
      })
    },

    // Moves a day one step up (-1) or down (1) in its plan's rotation.
    async moveDay(dayId: string, direction: -1 | 1): Promise<void> {
      await db.transaction('rw', db.planDays, db.outbox, async () => {
        const day = await repos.planDays.get(dayId)
        if (day === undefined) throw new Error(`No plan day ${dayId}`)
        const days = await db.planDays.where('planId').equals(day.planId).toArray()
        for (const { id, position } of movePlanDay(days, dayId, direction)) {
          await repos.planDays.update(id, { position })
        }
      })
    },

    // Appends an exercise to a day with the default sets and rep range; a
    // cardio exercise gets one set (its rep range is never shown).
    async addItem(dayId: string, exerciseId: string): Promise<PlanItem> {
      return db.transaction('rw', db.planDays, db.planItems, db.exercises, db.outbox, async () => {
        const day = await repos.planDays.get(dayId)
        if (day === undefined) throw new Error(`No plan day ${dayId}`)
        const items = await db.planItems.where('planDayId').equals(dayId).toArray()
        const exercise = builtInsById.get(exerciseId) ?? (await db.exercises.get(exerciseId)) ?? {}
        return repos.planItems.create({
          planId: day.planId,
          planDayId: dayId,
          exerciseId,
          position: nextPosition(items),
          supersetGroup: null,
          ...domainConfig.newPlanItem,
          ...(exerciseLogType(exercise) === 'cardio'
            ? { targetSets: domainConfig.newCardioPlanItemSets }
            : {}),
          restS: null,
          note: null,
        })
      })
    },

    // Joins an exercise of a day with the one after it into a superset, or
    // splits the superset between them; a workout from the day copies the groups.
    // A new superset starts with the longest rest and the most sets of its
    // members, which keep them if they are split again.
    async linkWithNext(itemId: string, linked: boolean): Promise<void> {
      await db.transaction('rw', db.planItems, db.outbox, db.exercises, async () => {
        const items = await dayItemsOf(itemId)
        const changes = linked ? linkWithNext(items, itemId) : unlinkFromNext(items, itemId)
        for (const { id, supersetGroup } of changes) {
          await repos.planItems.update(id, { supersetGroup })
        }
        const restOf = await restResolver(db.exercises)
        const after = await dayItemsOf(itemId)
        for (const { id, value } of sharedValueChanges(after, restOf, (item) => item.restS)) {
          await repos.planItems.update(id, { restS: value })
        }
        const sets = (item: PlanItem) => item.targetSets
        for (const { id, value } of sharedValueChanges(after, sets, sets)) {
          await repos.planItems.update(id, { targetSets: value })
        }
      })
    },

    // Sets a superset's rest, taken after each round, or its number of rounds
    // on every member; on the item alone when it stands alone.
    async updateSuperset(
      itemId: string,
      changes: Partial<Pick<PlanItem, 'restS' | 'targetSets'>>,
    ): Promise<void> {
      await db.transaction('rw', db.planItems, db.outbox, async () => {
        for (const { id } of supersetMembers(await dayItemsOf(itemId), itemId)) {
          await repos.planItems.update(id, changes)
        }
      })
    },

    // `updateSuperset` for a change relative to the stored rounds or rest, read
    // in the same transaction so quick taps all count (L-073).
    async stepSuperset(
      itemId: string,
      change: (
        shared: Pick<PlanItem, 'targetSets'> & { restS: number },
      ) => Partial<Pick<PlanItem, 'restS' | 'targetSets'>>,
    ): Promise<void> {
      await db.transaction('rw', db.planItems, db.outbox, db.exercises, async () => {
        const members = supersetMembers(await dayItemsOf(itemId), itemId)
        const restOf = await restResolver(db.exercises)
        const changes = change({
          targetSets: supersetValue(members, (item) => item.targetSets),
          restS: supersetValue(members, restOf),
        })
        for (const { id } of members) await repos.planItems.update(id, changes)
      })
    },

    // Changes an item's rep range from the stored one, in one transaction.
    async stepReps(
      itemId: string,
      change: (item: PlanItem) => Pick<PlanItem, 'repsMin' | 'repsMax'>,
    ): Promise<void> {
      await db.transaction('rw', db.planItems, db.outbox, async () => {
        const item = await repos.planItems.get(itemId)
        if (item === undefined) throw new Error(`No plan item ${itemId}`)
        await repos.planItems.update(itemId, change(item))
      })
    },

    // Gives plan items the rests the rest habit suggests (`restHabit`) in one
    // transaction and returns what `undoRests` needs. An item that no longer
    // has the rest the suggestion was made from is left alone, so a second tap
    // finds nothing to do.
    async applyRests(changes: readonly PlanRestChange[]): Promise<AppliedRest[]> {
      return db.transaction('rw', db.planItems, db.outbox, db.exercises, async () => {
        const restOf = await restResolver(db.exercises)
        const applied: AppliedRest[] = []
        for (const { itemId, fromS, toS } of changes) {
          const item = await repos.planItems.get(itemId)
          if (item === undefined || restOf(item) !== fromS) continue
          await repos.planItems.update(itemId, { restS: toS })
          applied.push({ itemId, before: item.restS, toS })
        }
        return applied
      })
    },

    // Puts back the rests `applyRests` changed, except one edited since.
    async undoRests(applied: readonly AppliedRest[]): Promise<void> {
      await db.transaction('rw', db.planItems, db.outbox, async () => {
        for (const { itemId, before, toS } of applied) {
          const item = await repos.planItems.get(itemId)
          if (item?.restS === toS) await repos.planItems.update(itemId, { restS: before })
        }
      })
    },

    // Gives plan items the sets a volume suggestion adds (`planSetAdvice`) in one
    // transaction and returns the changes made, for `undoSets`. An item whose
    // sets are no longer those the suggestion was made from, or that has joined
    // a superset since, is left alone, so a second tap finds nothing to do.
    async applySets(changes: readonly PlanSetChange[]): Promise<PlanSetChange[]> {
      return db.transaction('rw', db.planItems, db.outbox, async () => {
        const applied: PlanSetChange[] = []
        for (const change of changes) {
          const item = await repos.planItems.get(change.itemId)
          if (item?.targetSets !== change.fromSets) continue
          if (supersetMembers(await dayItemsOf(item.id), item.id).length > 1) continue
          await repos.planItems.update(item.id, { targetSets: change.toSets })
          applied.push(change)
        }
        return applied
      })
    },

    // Puts back the sets `applySets` changed, except on an item edited since.
    async undoSets(applied: readonly PlanSetChange[]): Promise<void> {
      await db.transaction('rw', db.planItems, db.outbox, async () => {
        for (const { itemId, fromSets, toSets } of applied) {
          const item = await repos.planItems.get(itemId)
          if (item?.targetSets === toSets) {
            await repos.planItems.update(itemId, { targetSets: fromSets })
          }
        }
      })
    },

    // Moves an exercise of a day one step up (-1) or down (1), keeping
    // supersets together (`moveItem`).
    async moveItem(itemId: string, direction: -1 | 1): Promise<void> {
      await db.transaction('rw', db.planItems, db.outbox, async () => {
        for (const { id, position } of moveItem(await dayItemsOf(itemId), itemId, direction)) {
          await repos.planItems.update(id, { position })
        }
      })
    },

    // Saves a finished workout as a new last day of the active plan, or of a
    // new plan (which becomes active) when there is none (`planItemsFromWorkout`).
    // `dayName` gets the day's number in the rotation.
    async saveWorkoutAsDay(
      workoutId: string,
      names: { plan: string; day: (n: number) => string },
    ): Promise<PlanDay> {
      const tables = [db.plans, db.planDays, db.planItems, db.outbox]
      const reads = [db.workoutExercises, db.workoutSets]
      return db.transaction('rw', [...tables, ...reads], async () => {
        const slots = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
        const sets = await db.workoutSets.where('workoutId').equals(workoutId).toArray()
        let plan = await activePlan()
        plan ??= await repos.plans.create({
          name: names.plan,
          activatedAt: now().toISOString(),
        })
        const days = await db.planDays.where('planId').equals(plan.id).toArray()
        const day = await repos.planDays.create({
          planId: plan.id,
          name: names.day(days.filter(live).length + 1),
          position: nextPosition(days),
        })
        for (const item of planItemsFromWorkout(slots, sets)) {
          await repos.planItems.create({ ...item, planId: plan.id, planDayId: day.id })
        }
        return day
      })
    },

    // What the Workout tab offers: the active plan's next day (`nextPlanDay`),
    // its place in the rotation and its exercises. Null without an active plan
    // or when the plan has no days. With `before`, as it stood before that day.
    async upNext(before?: LocalDate): Promise<UpNext | null> {
      const plan = activePlanOf(await db.plans.toArray())
      if (plan === undefined) return null
      const days = await db.planDays.where('planId').equals(plan.id).toArray()
      const workouts = await db.workouts
        .where('planDayId')
        .anyOf(days.filter(live).map((day) => day.id))
        .filter(
          (workout) =>
            live(workout) &&
            workout.endedAt !== null &&
            (before === undefined || workout.localDate < before),
        )
        .toArray()
      // Only the latest workout decides, so a long log is not read whole (L-092).
      const latest = latestPlanWorkout(days, workouts)?.id ?? ''
      const slots = await db.workoutExercises.where('workoutId').equals(latest).toArray()
      const sets = await db.workoutSets.where('workoutId').equals(latest).toArray()
      const items = await db.planItems.where('planId').equals(plan.id).filter(live).toArray()
      const day = nextPlanDay(days, workouts, slots, sets)
      if (day === undefined) return null
      const rotation = days.filter(live).toSorted(byPosition)
      return {
        plan,
        day,
        n: rotation.indexOf(day) + 1,
        days: rotation,
        items: items.filter((item) => item.planDayId === day.id).toSorted(byPosition),
        again: cutShort(slots, sets),
      }
    },
  }
}

export type PlanStore = ReturnType<typeof createPlanStore>
