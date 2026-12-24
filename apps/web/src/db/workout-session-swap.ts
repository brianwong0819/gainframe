import {
  BUILT_IN_EXERCISES,
  type BuiltInExercise,
  type Exercise,
  lastTrained,
  leadingWarmUps,
  supersetMembers,
  swapCandidates,
  withoutWarmUps,
  type WorkoutExercise,
  type WorkoutSet,
} from '@gainframe/shared'

import { exerciseHistory, ONLY_TURN } from './exercise-history'
import type { Repositories } from './repositories'
import type { GainframeDb } from './schema'
import { firstRound, live, type SessionRows } from './workout-session-rows'
import type { SessionPrefill } from './workout-session-prefill'

// An exercise offered in place of a slot's, with the first working set of its
// last workout; null when it was never trained.
export interface SwapOption {
  exercise: BuiltInExercise | Exercise
  last: WorkoutSet | null
}

// What `undoSwap` needs to put a swap back: the slot that was swapped, whether
// it was removed (it had no completed set), the planned sets it lost, the new
// slot, and the superset partners' slots that took over their later rounds,
// with how far their sets' positions moved down. `leftSuperset` is true when
// the old slot left its superset with only its warm-ups done.
export interface ExerciseSwap {
  slot: WorkoutExercise
  slotRemoved: boolean
  leftSuperset: boolean
  sets: WorkoutSet[]
  newSlotId: string
  // The new exercise's first set.
  firstSetId: string
  splitSlots: { fromId: string; toId: string; shift: number }[]
}

// Putting another exercise in the place of one, and back.
export function createSwapWrites(
  db: GainframeDb,
  repos: Repositories,
  rows: SessionRows,
  prefill: SessionPrefill,
) {
  const { writeTables, getWorkout, getSlot, liveSlots, slotSets } = rows
  const { prefillTables, exerciseFacts, createSet } = prefill

  return {
    // The exercises to offer in place of a slot's (`swapCandidates`), best first.
    async swapOptions(slotId: string): Promise<SwapOption[]> {
      const slot = await getSlot(slotId)
      const workout = await getWorkout(slot.workoutId)
      const own = await db.exercises.toArray()
      const exercise = [...BUILT_IN_EXERCISES, ...own].find(({ id }) => id === slot.exerciseId)
      if (exercise === undefined) return []
      const library = [...BUILT_IN_EXERCISES, ...own.filter(live)].filter(
        ({ muscle }) => muscle === exercise.muscle,
      )
      const sets = await db.workoutSets
        .where('exerciseId')
        .anyOf(library.map(({ id }) => id))
        .toArray()
      const offered = swapCandidates({
        exercise,
        library,
        inWorkout: new Set((await liveSlots(workout.id)).map(({ exerciseId }) => exerciseId)),
        lastTrained: lastTrained(sets.filter(live)),
      })
      const options: SwapOption[] = []
      for (const candidate of offered) {
        const { previous } = await exerciseHistory(db, candidate.id, workout, ONLY_TURN)
        const last = previous.find(({ kind }) => kind !== 'warmup') ?? null
        options.push({ exercise: candidate, last })
      }
      return options
    },

    // Puts another exercise in a slot's place for this workout; the plan stays
    // as it is. The new slot takes the number of sets still to do (undone
    // warm-ups aside; one set for cardio), prefilled from the new exercise's own
    // history, and the slot's rep range and rest. Completed sets stay with the
    // old exercise, whose slot is kept for them just before the new one; without
    // any, the old slot is removed and its note moves along.
    //
    // A superset swapped after its first rounds is split at the round where the
    // swapped exercise stands: the rounds up to there stay as they were, and the
    // later rounds of every member move to a new superset with the new exercise,
    // so the exercises still alternate round by round. With only warm-ups done,
    // no round has started: the old exercise leaves the superset with them, and
    // the new one takes its place.
    async swapExercise(slotId: string, exerciseId: string): Promise<ExerciseSwap> {
      return db.transaction('rw', prefillTables, async () => {
        const slot = await getSlot(slotId)
        const workout = await getWorkout(slot.workoutId)
        const sets = (await slotSets(slotId)).filter(live)
        const toDo = sets.filter(({ completedAt }) => completedAt === null)
        const done = sets.length - toDo.length
        const slots = await liveSlots(workout.id)
        const members = supersetMembers(slots, slotId)

        // The rounds the swapped exercise has done.
        const rounds = sets
          .slice(leadingWarmUps(sets))
          .filter(({ completedAt }) => completedAt !== null).length
        const inPlace = rounds === 0

        const later: { member: WorkoutExercise; sets: WorkoutSet[] }[] = []
        for (const member of inPlace ? [] : members) {
          const all = (await slotSets(member.id)).filter(live)
          const left = all.slice(leadingWarmUps(all) + rounds)
          if (member.id === slotId || left.length > 0) later.push({ member, sets: left })
        }
        const end = Math.max(...members.map(({ position }) => position))
        for (const { id, position } of slots) {
          if (position > end) {
            await repos.workoutExercises.update(id, { position: position + later.length })
          }
        }
        // Its warm-ups stay on the old exercise's card, before the superset.
        const before = Math.min(...members.map(({ position }) => position))
        if (inPlace && done > 0) {
          for (const { id, position } of slots) {
            if (position >= before) {
              await repos.workoutExercises.update(id, { position: position + 1 })
            }
          }
          await repos.workoutExercises.update(slotId, { position: before, supersetGroup: null })
        }
        const group = Math.max(-1, ...slots.map(({ supersetGroup }) => supersetGroup ?? -1)) + 1
        const placeOf = (memberId: string) =>
          inPlace
            ? {
                position: slot.position + (done > 0 ? 1 : 0),
                supersetGroup: slot.supersetGroup,
              }
            : {
                position: end + 1 + later.findIndex(({ member }) => member.id === memberId),
                supersetGroup: later.length > 1 ? group : null,
              }

        const { logType } = await exerciseFacts(exerciseId)
        const sameLog = logType === (await exerciseFacts(slot.exerciseId)).logType
        const added = await repos.workoutExercises.create({
          workoutId: workout.id,
          exerciseId,
          ...placeOf(slotId),
          note: done === 0 ? slot.note : null,
          repsMin: sameLog ? slot.repsMin : null,
          repsMax: sameLog ? slot.repsMax : null,
          restS: slot.restS,
          planNote: null,
        })
        for (const { id } of toDo) await repos.workoutSets.remove(id)
        if (done === 0) await repos.workoutExercises.remove(slotId)
        const first = await createSet(added, workout)
        const working = withoutWarmUps(toDo).length
        for (let n = 1; n < (logType === 'cardio' ? 1 : working); n += 1) {
          await createSet(added, workout)
        }

        const splitSlots: ExerciseSwap['splitSlots'] = []
        for (const { member, sets: left } of later) {
          if (member.id === slotId) continue
          // Their positions count rounds, without the warm-ups left behind.
          const round = firstRound(await slotSets(member.id)) + rounds
          const shift = (left[0]?.position ?? round) - round
          const to = await repos.workoutExercises.create({ ...member, ...placeOf(member.id) })
          for (const { id, position } of left) {
            await repos.workoutSets.update(id, {
              workoutExerciseId: to.id,
              position: position - shift,
            })
          }
          splitSlots.push({ fromId: member.id, toId: to.id, shift })
        }
        return {
          slot,
          slotRemoved: done === 0,
          leftSuperset: inPlace && done > 0,
          sets: toDo,
          newSlotId: added.id,
          firstSetId: first.id,
          splitSlots,
        }
      })
    },

    // Puts a swap back: the old exercise returns with the sets it had to do, and
    // a split superset is whole again. Does nothing once a set of the new
    // exercise is done, so no logged set is lost. Returns the old exercise's slot,
    // or null when nothing was put back.
    async undoSwap(swap: ExerciseSwap): Promise<string | null> {
      return db.transaction('rw', writeTables, async () => {
        const added = (await slotSets(swap.newSlotId)).filter(live)
        if (added.some(({ completedAt }) => completedAt !== null)) return null
        const { position: place } = await getSlot(swap.newSlotId)
        await repos.workoutExercises.remove(swap.newSlotId)
        const { id: workoutExerciseId } = swap.slotRemoved
          ? await repos.workoutExercises.create(swap.slot)
          : swap.slot
        if (swap.leftSuperset) {
          const { supersetGroup } = swap.slot
          await repos.workoutExercises.update(swap.slot.id, { position: place, supersetGroup })
        }
        // Sets put on a slot made anew start at the old slot's first round, so a
        // set deleted before the swap does not make it look split (`firstRound`).
        const start = firstRound(await slotSets(swap.slot.id))
        const shift = swap.slotRemoved ? (swap.sets[0]?.position ?? start) - start : 0
        for (const set of swap.sets) {
          await repos.workoutSets.create({
            ...set,
            workoutExerciseId,
            position: set.position - shift,
          })
        }
        for (const { fromId, toId, shift } of swap.splitSlots) {
          for (const { id, position } of (await slotSets(toId)).filter(live)) {
            await repos.workoutSets.update(id, {
              workoutExerciseId: fromId,
              position: position + shift,
            })
          }
          await repos.workoutExercises.remove(toId)
        }
        return workoutExerciseId
      })
    },
  }
}
