import { describe, expect, it } from 'vitest'

import {
  AWKWARD,
  AWKWARD_FULL_DAY,
  AWKWARD_TODAY as TODAY,
  AWKWARD_ZONE,
  awkwardLog,
} from './awkward-log.ts'
import { BUILT_IN_EXERCISES } from './built-in-exercises.ts'
import { domainConfig } from './config.ts'
import type { EaseBack } from './domain/progression.ts'
import * as shared from './index.ts'
import {
  addDays,
  bestWeightKg,
  type DatedPerformance,
  daysBetween,
  easeBack,
  fromKg,
  latestSlots,
  type LocalDate,
  NO_CUSTOM_STEPS,
  previousPerformance,
  strengthHistory,
  weightStepFor,
  withoutWarmUps,
  type WorkoutSet,
} from './index.ts'

// Runs the rules over one awkward log, as it stood on each day of it, and checks
// what must hold whatever the log looks like (M9-12). The examples a rule was
// designed from stay in its own test.

const YESTERDAY = addDays(TODAY, -1)
const all = awkwardLog()
const range = { repsMin: 8, repsMax: 12 }
const muscles = shared.exerciseMuscles(all.custom)
const load = shared.loadRules(all.custom)
const firstDay = all.workouts[0]?.localDate ?? TODAY
const days = Array.from({ length: daysBetween(firstDay, TODAY) + 1 }, (_, n) =>
  addDays(firstDay, n),
)

const exercises = Object.entries(AWKWARD).map(([key, id]) => {
  const { muscle, equipment, logType } =
    BUILT_IN_EXERCISES.find((exercise) => exercise.id === id) ??
    all.custom.find((exercise) => exercise.id === id) ??
    expect.fail(`No exercise ${key}`)
  const unit = all.units.get(id) ?? 'kg'
  return {
    key,
    id,
    muscle,
    equipment,
    unit,
    logType: logType ?? 'weight_reps',
    bodyweight: equipment === 'bodyweight',
    step: weightStepFor(equipment, unit),
  }
})
type AwkwardExercise = (typeof exercises)[number]
const lifted = exercises.filter(({ logType }) => logType === 'weight_reps')
const loaded = lifted.filter(({ bodyweight }) => !bodyweight)

const isWorking = ({ kind }: WorkoutSet) => kind === 'working' || kind === 'failure'
const onStep = (kg: number, { unit, step }: AwkwardExercise) => {
  const steps = fromKg(kg, unit) / step
  return Math.abs(steps - Math.round(steps)) < 1e-6
}
const topKg = (sets: readonly WorkoutSet[]) => bestWeightKg(sets) ?? 0
// Pairs a finding with where it was made, so a failure names the day.
const at = <T>(day: LocalDate, key: string, value: T) => ({ day, key, value })

type Log = ReturnType<typeof awkwardLog>

/** An exercise's workouts before `day`, the latest first, as the app reads them. */
function performances(log: Log, exerciseId: string, day: LocalDate): DatedPerformance[] {
  const found: DatedPerformance[] = []
  let before = `${day}T00:00:00.000Z`
  for (;;) {
    const sets = previousPerformance({ exerciseId, before, ...log })
    const workout = log.workouts.find(({ id }) => id === sets[0]?.workoutId)
    if (workout === undefined) return found
    found.push({ localDate: workout.localDate, sets })
    before = workout.startedAt
  }
}

const trainingLog = (log: Log) => ({ ...log, muscles, steps: NO_CUSTOM_STEPS })
const pointsOf = (log: Log, { id, bodyweight }: AwkwardExercise) =>
  strengthHistory({ exerciseId: id, ...log, measure: bodyweight ? 'reps' : 'e1rm' })
const verdictOf = (log: Log, exercise: AwkwardExercise, today: LocalDate) =>
  shared.plateauVerdict({
    log: trainingLog(log),
    exercise,
    points: pointsOf(log, exercise),
    today,
  })
const entriesOf = (log: Log) => shared.summarizeHistory({ ...log, load })
const factsOf = (log: Log, today: LocalDate) =>
  shared.knownFacts({
    ...log,
    today,
    timeZone: AWKWARD_ZONE,
    weights: shared.dailyWeights(log.weighIns),
    items: log.mealItems,
    corrections: [],
  })
const foodDaysOf = (log: Log) => shared.journeyFoodDays(log.meals, log.mealItems)

// Every rule named by a check below; the last test compares the list with what
// the package exports.
const checked = new Set<string>()
function check(rules: readonly (keyof typeof shared)[], title: string, run: () => void) {
  for (const rule of rules) checked.add(rule)
  // Replaying the log takes about a second; CI's runner is slower (L-068).
  it(title, run, 30_000)
}

describe('last time and the sets it prefills', () => {
  check(
    ['previousPerformance', 'withoutWarmUps', 'bestWeightKg'],
    'reads one whole workout, slot by slot, and none of only warm-ups',
    () => {
      for (const { key, id } of exercises) {
        for (const { sets } of performances(all, id, addDays(TODAY, 1))) {
          const [first] = sets
          const whole = all.sets.filter(
            (set) => set.workoutId === first?.workoutId && set.exerciseId === id,
          )
          expect(sets, key).toEqual(whole)
          expect(withoutWarmUps(sets), key).not.toEqual([])
        }
      }
    },
  )

  check(
    ['trainedThroughBreak'],
    'finds no break of an exercise its own workouts were trained through',
    () => {
      for (const { key, id } of exercises) {
        for (const day of days) {
          const done = performances(awkwardLog(addDays(day, -1)), id, day)
          const own = [day, ...done.map(({ localDate }) => localDate)]
          expect(shared.trainedThroughBreak(own, own), `${key} on ${day}`).toBe(false)
        }
      }
    },
  )

  check(
    ['slotTurns', 'setsOfTurn'],
    'compares the heavy bench with the heavy one and the light with the light one',
    () => {
      const { slots, sets } = all
      const bench = slots.filter(({ exerciseId }) => exerciseId === AWKWARD.bench)
      const heavyIds = new Set(bench.filter(({ position }) => position === 0).map(({ id }) => id))
      const working = withoutWarmUps(sets.filter(({ exerciseId }) => exerciseId === AWKWARD.bench))
      const [heavy, light] = [0, 1].map((turn) =>
        shared.setsOfTurn({ slots: bench, sets: working, turn, turns: 2 }),
      )
      expect(heavy).toEqual(working.filter((set) => heavyIds.has(set.workoutExerciseId)))
      expect(light).toEqual(working.filter((set) => !heavyIds.has(set.workoutExerciseId)))
      expect(light).not.toEqual([])
      // Every other exercise has one turn, the pushdown split by a swap too.
      const turns = shared.slotTurns(slots, sets)
      for (const { id, exerciseId } of slots) {
        if (exerciseId !== AWKWARD.bench) expect(turns.get(id), exerciseId).toBe(0)
      }
    },
  )

  check(
    ['nextSetValues', 'nextTimedValues', 'setsTakingWeight', 'setsFollowingWeight'],
    'starts the planned sets from the working sets of last time',
    () => {
      for (const { key, id, logType } of exercises) {
        for (const { sets } of performances(all, id, addDays(TODAY, 1))) {
          const last = withoutWarmUps(sets)
          const current: WorkoutSet[] = []
          for (const [position, source] of last.entries()) {
            const values =
              logType === 'weight_reps'
                ? shared.nextSetValues(sets, current)
                : shared.nextTimedValues(logType, sets, current)
            const { kind, weightKg, reps } = source
            expect(values, key).toMatchObject({ kind, weightKg, reps })
            current.push({ ...source, ...values, position, completedAt: null })
          }
          for (const warmUp of sets.filter(({ kind }) => kind === 'warmup')) {
            const unset = current.map((set) => ({ ...set, position: 9, weightKg: 0 }))
            const same = current.map((set) => ({ ...set, position: 9, weightKg: warmUp.weightKg }))
            expect(shared.setsTakingWeight(warmUp, unset), key).toEqual([])
            expect(shared.setsFollowingWeight(warmUp, same), key).toEqual([])
          }
        }
      }
    },
  )

  check(
    ['warmUpOffer'],
    'offers warm-ups that are loaded, on the step and lighter than the first set',
    () => {
      for (const exercise of loaded) {
        const [last] = performances(all, exercise.id, addDays(TODAY, 1))
        const sets = withoutWarmUps(last?.sets ?? []).map((set) => ({ ...set, completedAt: null }))
        const { id, unit } = exercise
        const bar = shared.exerciseBar(id, exercise, unit, { kg: {}, lb: {} })?.weight ?? 0
        const offer = shared.warmUpOffer({
          slots: [{ exercise, sets }],
          index: 0,
          ...exercise,
          bar,
        })
        for (const { weightKg } of offer) {
          expect(weightKg, exercise.key).toBeGreaterThan(0)
          expect(weightKg, exercise.key).toBeLessThan(sets[0]?.weightKg ?? 0)
          expect(onStep(weightKg, exercise), exercise.key).toBe(true)
        }
      }
    },
  )

  check(
    ['leadingWarmUps', 'setOrder', 'restSlotAfter', 'earlierRoundToDo', 'numberSets'],
    'counts rounds without the warm-ups before them',
    () => {
      for (const { id } of all.workouts) {
        const slots = all.slots.filter(({ workoutId }) => workoutId === id)
        const sets = all.sets.filter(({ workoutId }) => workoutId === id)
        const listed = slots.map((slot) => ({
          slot,
          sets: sets.filter(({ workoutExerciseId }) => workoutExerciseId === slot.id),
        }))
        const order = shared.setOrder(listed)
        expect(new Set(order)).toEqual(new Set(sets))
        expect(order).toHaveLength(sets.length)
        // Done in that order, no set comes before one of an earlier round.
        const open = sets.map((set) => ({ ...set, completedAt: null as string | null }))
        for (const { id: setId, completedAt, workoutExerciseId: slotId, position } of order) {
          expect(shared.earlierRoundToDo(slots, open, slotId, position)).toBeNull()
          const done = open.find((set) => set.id === setId)
          if (done !== undefined) done.completedAt = completedAt
          const rest = shared.restSlotAfter(slots, open, slotId, position)
          const members = shared.supersetMembers(slots, slotId)
          if (rest !== null) expect(rest).toBe(members.at(-1)?.id)
        }
        for (const { sets: own } of listed) {
          const first = shared.numberSets(own).find(({ warmUp }) => !warmUp)
          expect(first?.n ?? 1).toBe(1)
          expect(shared.leadingWarmUps(own)).toBe(own.length - withoutWarmUps(own).length)
        }
      }
    },
  )
})

describe('the weight of the next workouts', () => {
  // Trains as `easeBack` says, from `day` on, until it has nothing to say.
  function returnFrom(exercise: AwkwardExercise, day: LocalDate): EaseBack[] {
    const done = performances(awkwardLog(addDays(day, -1)), exercise.id, day)
    const steps: EaseBack[] = []
    for (let today = day; steps.length < 20; today = addDays(today, 3)) {
      const next = easeBack({ ...exercise, performances: done, today, range })
      if (next === null) return steps
      steps.push(next)
      done.unshift({ localDate: today, sets: next.sets })
    }
    return expect.fail(`${exercise.key} never gets back from ${day}`)
  }
  // Every training day, and coming back weeks after the log ends.
  const starts = [
    ...new Set(all.workouts.map(({ localDate }) => localDate)),
    ...[25, 50, 90].map((later) => addDays(TODAY, later)),
  ]
  const returns = lifted.flatMap((exercise) =>
    starts.flatMap((day) => {
      const steps = returnFrom(exercise, day)
      return steps.length === 0 ? [] : [{ exercise, day, steps }]
    }),
  )

  check(
    ['easeBack', 'easeBackHistory'],
    'climbs back after a break, never down, and reaches the old weight',
    () => {
      const breaks = new Set(returns.map(({ steps }) => steps[0]?.days))
      expect(breaks.size).toBeGreaterThan(4)
      for (const { exercise, day, steps } of returns) {
        const climb = steps.map(({ start }) => start)
        const target = steps[0]?.target
        expect(
          at(
            day,
            exercise.key,
            climb.toSorted((a, b) => a - b),
          ),
        ).toEqual(at(day, exercise.key, climb))
        // Followed from the start: a log may give up half way.
        if (steps[0]?.workout === 1) {
          expect(at(day, exercise.key, climb.at(-1))).toEqual(at(day, exercise.key, target))
        }
        expect(climb.length).toBeLessThan(shared.easeBackHistory())
      }
    },
  )

  check(
    ['easeBack'],
    'never empties the bar, starts above the last weight, or lets a later set outweigh the first',
    () => {
      for (const { exercise, day, steps } of returns) {
        const [last] = performances(all, exercise.id, day)
        const value = (set: WorkoutSet) => (exercise.bodyweight ? set.reps : set.weightKg)
        const top = Math.max(...(last?.sets ?? []).filter(isWorking).map(value))
        const [first] = steps
        if (first?.workout === 1) {
          expect(at(day, exercise.key, first.start <= top)).toEqual(at(day, exercise.key, true))
        }
        for (const { start, target, sets } of steps) {
          expect(start, `${exercise.key} ${day}`).toBeGreaterThan(0)
          for (const set of sets) {
            expect(value(set), `${exercise.key} ${day}`).toBeGreaterThan(0)
            if (exercise.bodyweight && set.kind === 'warmup') continue
            expect(value(set), `${exercise.key} ${day}`).toBeLessThanOrEqual(start)
          }
          if (!exercise.bodyweight && start !== target) {
            expect(onStep(start, exercise), `${exercise.key} ${day}`).toBe(true)
          }
        }
      }
    },
  )

  check(
    ['progressionFor', 'progressedSets', 'performancesSinceBreak', 'defaultRepRange'],
    'adds at most one step to the working sets, on the step, and leaves the others alone',
    () => {
      const kinds = new Set<string>()
      for (const exercise of lifted) {
        for (const day of days) {
          const done = shared.performancesSinceBreak(
            performances(awkwardLog(addDays(day, -1)), exercise.id, day),
            day,
          )
          const previous = done[0]?.sets ?? []
          const progression = shared.progressionFor({
            ...exercise,
            performances: done.map(({ sets }) => sets),
            range,
            topWorkouts: domainConfig.progression.topWorkouts,
          })
          if (progression === null) continue
          kinds.add(progression.kind)
          const next = shared.progressedSets(previous, progression, range)
          expect(next).toHaveLength(previous.length)
          for (const [index, set] of next.entries()) {
            const before = previous[index]
            if (before === undefined) continue
            const heavier = progression.kind === 'heavier' && isWorking(before)
            if (!heavier) {
              expect(set.weightKg).toBe(before.weightKg)
              continue
            }
            const added =
              fromKg(set.weightKg, exercise.unit) - fromKg(before.weightKg, exercise.unit)
            expect(added, `${exercise.key} ${day}`).toBeGreaterThan(0)
            expect(added, `${exercise.key} ${day}`).toBeLessThanOrEqual(exercise.step + 1e-6)
            expect(onStep(set.weightKg, exercise), `${exercise.key} ${day}`).toBe(true)
          }
        }
      }
      expect([...kinds].toSorted()).toEqual(['building', 'heavier', 'moreReps'])
    },
  )
})

describe('plateaus', () => {
  check(['latestSlots'], 'count a workout once however many slots an exercise has', () => {
    for (const { key, id } of exercises) {
      const mine = all.sets.filter(({ exerciseId }) => exerciseId === id)
      // A workout given up after its warm-up does not count.
      const trained = [...new Set(withoutWarmUps(mine).map(({ workoutId }) => workoutId))]
      const found = latestSlots({ exerciseId: id, ...all, count: Infinity })
      expect(found, key).toHaveLength(trained.length)
      for (const { sets } of found) {
        const { workoutId } = sets[0] ?? {}
        expect(sets, key).toEqual(mine.filter((set) => set.workoutId === workoutId))
      }
    }
  })

  check(
    [
      ...(['plateauVerdict', 'plateauOf', 'plateauAdvice', 'plateauSpan'] as const),
      ...(['hasAddedLoad', 'inLighterWeek', 'plateauSnapshot'] as const),
    ],
    'wait for a break and a lighter week, and drop to a weight that can be loaded',
    () => {
      const advised = new Set<string>()
      for (const exercise of lifted) {
        for (const day of days) {
          const log = awkwardLog(day)
          const verdict = verdictOf(log, exercise, day)
          if (verdict === null) continue
          const { plateau, advice } = verdict
          advised.add(advice.kind)
          expect(shared.inLighterWeek(log.lighterWeeks, day), `${exercise.key} ${day}`).toBe(false)
          const since = new Set(
            log.sets
              .filter((set) => set.exerciseId === exercise.id && isWorking(set))
              .map(({ workoutId }) => log.workouts.find(({ id }) => id === workoutId))
              .filter((workout) => (workout?.localDate ?? '') > plateau.best.localDate),
          )
          expect(plateau.workoutsSince, `${exercise.key} ${day}`).toBe(since.size)
          if (advice.kind === 'dropLoad') {
            expect(advice.toKg).toBeGreaterThan(0)
            expect(advice.toKg).toBeLessThan(advice.fromKg)
            expect(onStep(advice.toKg, exercise)).toBe(true)
          }
          const { facts } = shared.plateauSnapshot({
            exercise,
            verdict,
            weights: shared.dailyWeights(log.weighIns),
            foodDays: foodDaysOf(log),
            targets: { proteinG: 130, kcal: 2900 },
            phase: 'bulk',
          })
          for (const { value } of Object.values(facts)) expect(value).toSatisfy(Number.isFinite)
        }
      }
      expect(advised).toContain('dropLoad')
    },
  )
})

describe('sets a week', () => {
  const from = addDays(TODAY, -20)
  const span = { from, to: TODAY }
  // A workout given up after its warm-up is no round of the plan.
  const inSpan = all.workouts.filter(
    ({ id, localDate }) =>
      localDate >= from && all.sets.some((set) => set.workoutId === id && isWorking(set)),
  )
  const roundsAWeek = inSpan.length / 3
  const usualSets = (exerciseId: string) =>
    all.sets.filter(
      (set) =>
        set.exerciseId === exerciseId &&
        isWorking(set) &&
        inSpan.some(({ id }) => id === set.workoutId),
    ).length / inSpan.length
  const { addSets } = domainConfig.plateau

  check(
    ['planSetAdvice', 'activePlanOf'],
    'turn into sets a workout by how often the plan is really trained',
    () => {
      const kinds = new Set<string>()
      for (const { muscle, id } of loaded) {
        if (muscle === 'full_body') continue
        const advice = shared.planSetAdvice({ ...all, ...span, muscle, exerciseId: id, addSets })
        if (advice === null) continue
        kinds.add(advice.kind)
        if (advice.kind === 'add') {
          const added = advice.changes.reduce(
            (sum, { fromSets, toSets }) => sum + toSets - fromSets,
            0,
          )
          expect(added, muscle).toBeGreaterThan(0)
          // Less would do: one set fewer a workout would miss the advice.
          expect((added - 1) * roundsAWeek, muscle).toBeLessThan(addSets)
        } else {
          expect(advice.recentSets, muscle).toBe(Math.round(usualSets(advice.exerciseId)))
          expect(advice.recentSets, muscle).toBeLessThan(advice.plannedSets)
        }
      }
      expect([...kinds].toSorted()).toEqual(['add', 'ahead'])
    },
  )

  check(['planSetAdvice'], 'name an exercise mostly skipped instead of planning more of it', () => {
    expect(
      shared.planSetAdvice({
        ...all,
        ...span,
        muscle: 'quads',
        exerciseId: AWKWARD.legPress,
        addSets,
      }),
    ).toMatchObject({ kind: 'ahead', exerciseId: AWKWARD.legPress, plannedSets: 3, recentSets: 0 })
  })

  check(
    ['trainingFrequency', 'planFit', 'lowMusclePlan'],
    "judge the plan by the days really trained, and never against Today's card",
    () => {
      const answers = new Set<string>()
      for (const day of days) {
        const log = awkwardLog(day)
        const frequency = shared.trainingFrequency({ ...log, today: day, corrections: [] })
        // Three, or two while one week of the last eight is full and the other
        // is the single workout between the two breaks.
        const lapsed = day >= '2026-11-16' && day < '2026-11-30'
        if (frequency !== null) expect(frequency.daysPerWeek, day).toBe(lapsed ? 2 : 3)
        const fit = shared.planFit({ ...log, frequency })
        if (fit === null) expect.fail('The plan has exercises')
        for (const { muscle, weeklySets, changes } of fit.short) {
          expect(weeklySets, muscle).toBeLessThan(domainConfig.muscleVolume.zones.effective)
          for (const { itemId, fromSets, toSets } of changes) {
            const item = log.planItems.find((one) => one.id === itemId)
            expect(item).toMatchObject({ targetSets: fromSets, supersetGroup: null })
            expect(toSets).toBeGreaterThan(fromSets)
          }
        }
        // Every group in turn as the one Today names.
        for (const { muscle, id } of loaded) {
          if (muscle === 'full_body') continue
          const low = { muscle, weeklySets: [2, 3], exerciseId: id }
          const answer = shared.lowMusclePlan({ ...log, low, fit, today: day })
          if (answer === null) continue
          answers.add(answer.kind)
          const short = fit.short.some((one) => one.muscle === muscle)
          if (answer.kind === 'add') expect(short, `${muscle} ${day}`).toBe(true)
          if (answer.kind === 'enough') expect(short, `${muscle} ${day}`).toBe(false)
        }
      }
      expect([...answers].toSorted()).toEqual(['add', 'ahead', 'enough'])
    },
  )

  check(
    ['muscleVolume', 'trainedDirectly', 'startingMuscle', 'lowMuscle', 'weeklyVolume'],
    'count each set once, without warm-ups, and call no muscle low in a lighter week',
    () => {
      const counted = withoutWarmUps(all.sets)
      const direct = counted.filter(
        ({ exerciseId }) => muscles.get(exerciseId)?.muscle !== 'full_body',
      )
      const volume = shared.muscleVolume({ ...all, muscles, from: firstDay, to: TODAY })
      const total = Object.values(volume).reduce((sum, { directSets }) => sum + directSets, 0)
      expect(total).toBe(direct.length)
      expect(
        volume[shared.startingMuscle(volume, shared.trainedDirectly(volume))].sets,
      ).toBeGreaterThan(0)

      const weeks = shared.weeklyVolume({ ...all, load, today: TODAY })
      const first = weeks[0]?.from ?? TODAY
      const recent = new Set(all.workouts.filter((w) => w.localDate >= first).map(({ id }) => id))
      expect(weeks.reduce((sum, { sets }) => sum + sets, 0)).toBe(
        counted.filter(({ workoutId }) => recent.has(workoutId)).length,
      )

      for (const day of days) {
        const log = awkwardLog(day)
        const low = shared.lowMuscle({ ...log, muscles, today: day })
        if (low === null) continue
        expect(shared.inLighterWeek(log.lighterWeeks, day), day).toBe(false)
        for (const sets of low.weeklySets) {
          expect(sets).toBeLessThan(domainConfig.muscleVolume.zones.effective)
        }
      }
    },
  )
})

describe('the history', () => {
  const entries = entriesOf(all)

  check(
    ['summarizeHistory', 'summarizeWorkout', 'recordBook', 'totalVolumeKg'],
    'lists each workout once and gives records only to working sets and holds',
    () => {
      expect(entries.map(({ workout }) => workout.id)).toEqual(
        all.workouts.map(({ id }) => id).toReversed(),
      )
      for (const { workout, summary } of entries) {
        const own = all.sets.filter(({ workoutId }) => workoutId === workout.id)
        const slots = all.slots.filter(({ workoutId }) => workoutId === workout.id)
        const earlier = new Set(
          all.workouts.filter((w) => w.startedAt < workout.startedAt).map(({ id }) => id),
        )
        const history = all.sets.filter(({ workoutId }) => earlier.has(workoutId))
        expect(summary).toEqual(
          shared.summarizeWorkout({ workout, slots, sets: own, history, load }),
        )
        expect(summary.setsDone).toBe(own.length)
        const lifts = withoutWarmUps(own).filter(({ durationS }) => durationS === null)
        expect(summary.volumeKg).toBeCloseTo(
          lifts.reduce((sum, { weightKg, reps }) => sum + weightKg * reps, 0),
        )
        for (const { record } of summary.exercises) {
          if (record !== null) expect(isWorking(record.set)).toBe(true)
        }
        // The workout in progress checks its records against the same book.
        const book = shared.recordBook(load)
        book.add(history)
        expect([...book.check(own).keys()].toSorted()).toEqual(
          summary.exercises.flatMap(({ record }) => record?.set.id ?? []).toSorted(),
        )
      }
    },
  )

  check(
    ['summarizeHistory', 'strengthHistory'],
    'names the same records on a past workout and on the exercise page',
    () => {
      const onPages = (measureOf: (exercise: AwkwardExercise) => shared.StrengthMeasure) =>
        lifted.flatMap((exercise) =>
          strengthHistory({ exerciseId: exercise.id, ...all, measure: measureOf(exercise) })
            .filter(({ record }) => record)
            .map(({ workoutId }) => `${workoutId} ${exercise.key}`),
        )
      const inWorkouts = entries.flatMap(({ workout, summary }) =>
        lifted
          .filter(({ id }) => summary.exercises.some(({ record }) => record?.set.exerciseId === id))
          .map(({ key }) => `${workout.id} ${key}`),
      )
      const byRule = onPages(({ bodyweight }) => (bodyweight ? 'reps' : 'e1rm'))
      expect(byRule.length).toBeGreaterThan(0)
      expect(new Set(byRule)).toEqual(new Set(inWorkouts))
      const byWeight = onPages(({ bodyweight }) => (bodyweight ? 'reps' : 'heaviest'))
      expect(new Set(byWeight)).toEqual(new Set(inWorkouts))
    },
  )

  check(['timedHistory'], 'follows a hold by its longest set and cardio by its totals', () => {
    const timed = exercises.flatMap((exercise) =>
      exercise.logType === 'weight_reps' ? [] : [{ ...exercise, logType: exercise.logType }],
    )
    let points = 0
    for (const { key, id, logType } of timed) {
      const history = shared.timedHistory({ exerciseId: id, logType, ...all })
      const times = new Map<string, number[]>()
      for (const set of all.sets) {
        if (set.exerciseId !== id || set.completedAt === null || set.kind === 'warmup') continue
        if (logType === 'duration' && set.kind === 'drop') continue
        times.set(set.workoutId, [...(times.get(set.workoutId) ?? []), set.durationS ?? 0])
      }
      const expected = all.workouts.flatMap(({ id: workoutId }) => {
        const own = times.get(workoutId)
        if (own === undefined) return []
        return logType === 'cardio'
          ? own.reduce((total, seconds) => total + seconds, 0)
          : Math.max(...own)
      })
      expect(
        history.map(({ durationS }) => durationS),
        key,
      ).toEqual(expected)
      expect(
        history.map(({ localDate }) => localDate),
        key,
      ).toEqual(history.map(({ localDate }) => localDate).toSorted())
      points += history.length
    }
    expect(points).toBeGreaterThan(0)
  })

  check(['bestSets'], 'shows the best set of each exercise once', () => {
    const best = shared.bestSets(all.sets)
    for (const { key, id } of loaded) {
      const mine = all.sets.filter(({ exerciseId }) => exerciseId === id)
      expect(best.get(id)?.weightKg, key).toBe(topKg(mine))
    }
  })

  check(['lastTrained'], 'knows when each exercise with a best set was last trained', () => {
    const last = shared.lastTrained(all.sets)
    expect([...last.keys()].sort()).toEqual([...shared.bestSets(all.sets).keys()].sort())
    for (const { exerciseId, completedAt, kind } of all.sets) {
      if (completedAt === null || kind === 'warmup') continue
      expect((last.get(exerciseId) ?? '') >= completedAt).toBe(true)
    }
  })

  check(
    ['compareSummaries'],
    'compares slots of an exercise with their like, or the heaviest',
    () => {
      const slotCounts = new Set<string>()
      for (const [index, { workout, summary }] of entries.entries()) {
        const earlier = entries[index + 1]
        if (earlier === undefined) continue
        const { topWeightDeltaKg } = shared.compareSummaries(summary, earlier.summary)
        for (const { key, id } of loaded) {
          const slotsOf = (exerciseSummaries: typeof summary.exercises) =>
            exerciseSummaries
              .filter(({ slot, topSet }) => slot.exerciseId === id && topSet !== null)
              .map(({ slot, sets }) => ({ id: slot.id, kg: topKg(sets) }))
          const [now, before] = [slotsOf(summary.exercises), slotsOf(earlier.summary.exercises)]
          if (now.length > 0 && before.length > 0) {
            slotCounts.add(`${String(now.length)}-${String(before.length)}`)
          }
          const deltas = now.map((slot) => topWeightDeltaKg.get(slot.id))
          const context = `${key} on ${workout.localDate}`
          if (now.length === before.length) {
            expect(deltas, context).toEqual(now.map(({ kg }, n) => kg - (before[n]?.kg ?? 0)))
            continue
          }
          const top = (slots: typeof now) => Math.max(...slots.map(({ kg }) => kg))
          const change = before.length === 0 ? [] : [top(now) - top(before)]
          expect(
            deltas.filter((delta) => delta !== undefined),
            context,
          ).toEqual(now.length === 0 ? [] : change)
        }
      }
      // An exercise with two slots both times, and in only one of the workouts.
      expect([...slotCounts].toSorted()).toEqual(['1-1', '2-1', '2-2'])
    },
  )

  check(
    [
      'strengthHistory',
      'journeyLifts',
      'estimateOneRepMax',
      'standingHistory',
      'strengthStanding',
      'raisedStanding',
    ],
    'plots one point a workout, never of a warm-up, a drop set or a hold',
    () => {
      const lifts = new Map(shared.journeyLifts(all).map((lift) => [lift.exerciseId, lift.points]))
      for (const { key, id, logType, bodyweight } of exercises) {
        const points = lifts.get(id) ?? []
        const mine = all.sets.filter(
          (set) =>
            set.exerciseId === id &&
            isWorking(set) &&
            (bodyweight || set.reps <= domainConfig.e1rmMaxReps),
        )
        const trained = logType === 'weight_reps' ? mine.map(({ workoutId }) => workoutId) : []
        expect(
          points.map(({ workoutId }) => workoutId),
          key,
        ).toEqual([...new Set(trained)])
        for (const { set } of points) expect(isWorking(set), key).toBe(true)
      }
      const input = {
        ...all,
        exerciseId: AWKWARD.bench,
        profile: { sex: 'male', birthYear: 2000 } as const,
      }
      const standing = shared.strengthStanding({ ...input, today: TODAY })
      expect(standing).toMatchObject({ kind: 'standing', best: { set: { kind: 'working' } } })
      const history = shared.standingHistory(input).map(({ workoutId }) => workoutId)
      expect(new Set(history).size).toBe(history.length)
      const raised = all.workouts.flatMap(
        (workout) => shared.raisedStanding({ ...input, workout }) ?? [],
      )
      expect(raised.length).toBeGreaterThan(0)
      for (const { best } of raised) expect(isWorking(best.set)).toBe(true)
    },
  )

  check(
    [
      'summarizeWeek',
      'totalWorkouts',
      'averageFullWeeks',
      'weeklySnapshot',
      'hasActivity',
      'reportFoodStart',
      'lighterReportWeek',
      'hasLighterWorkout',
      'newGainReading',
    ],
    'adds up a week to figures that exist',
    () => {
      for (const day of days.filter((_, n) => n % 7 === 0)) {
        const weekStart = shared.reportWeekStart(day)
        const week = shared.summarizeWeek(entries, weekStart)
        const own = all.workouts.filter(({ localDate }) => week.dates.includes(localDate))
        expect(week.workouts).toBe(own.length)
        const byDay = new Map(foodDaysOf(all).map((food) => [food.localDate, food]))
        const foodStart = shared.reportFoodStart(weekStart)
        const snapshot = shared.weeklySnapshot({
          ...all,
          weekStart,
          entries,
          muscles,
          weights: shared.dailyWeights(all.weighIns),
          foodDays: Array.from(
            { length: daysBetween(foodStart, week.dates.at(-1) ?? day) + 1 },
            (_, n) =>
              byDay.get(addDays(foodStart, n)) ?? { meals: 0, mainMeals: 0, proteinG: 0, kcal: 0 },
          ),
          targets: { proteinG: 130, kcal: 2900 },
          phase: 'bulk',
        })
        expect(shared.hasActivity(snapshot)).toBe(
          own.length > 0 || week.dates.some((d) => byDay.has(d)),
        )
        for (const { value } of Object.values(snapshot.facts))
          expect(value).toSatisfy(Number.isFinite)
        // No partly logged day in the averages.
        const { protein_avg: protein, kcal_avg: kcal } = snapshot.facts
        expect([undefined, AWKWARD_FULL_DAY.proteinG]).toContain(protein?.value)
        expect([undefined, AWKWARD_FULL_DAY.kcal]).toContain(kcal?.value)
      }
      // The log's lighter week marks the reports of one or two weeks, none it does not touch.
      const mondays = days.filter((day) => shared.weekDates(day)[0] === day)
      const lighter = mondays.filter((monday) =>
        shared.lighterReportWeek(all.lighterWeeks, all.workouts, monday),
      )
      expect([1, 2]).toContain(lighter.length)
      for (const monday of lighter) {
        const dates = shared.weekDates(monday)
        expect(dates.some((date) => shared.inLighterWeek(all.lighterWeeks, date))).toBe(true)
      }
      const weeks = shared.weeklyVolume({ ...all, load, today: TODAY })
      expect(shared.averageFullWeeks(weeks, ({ sets }) => sets)?.value).toBeGreaterThan(0)
    },
  )

  check(
    ['journey', 'journeyFoodDays', 'milestones', 'funFacts'],
    'tells the way since day one without a figure that does not exist',
    () => {
      for (const day of days) {
        const log = awkwardLog(day)
        const [own, foodDays] = [entriesOf(log), foodDaysOf(log)]
        const path = shared.journey({
          today: day,
          entries: own,
          lifts: shared.journeyLifts(log),
          weights: shared.dailyWeights(log.weighIns),
          foodDays,
          proteinTargetG: 130,
        })
        if (path === null) return expect.fail(`No journey on ${day}`)
        expect(path.workouts).toBe(log.workouts.length)
        for (const week of [path.compare?.first, path.compare?.last]) {
          expect([undefined, null, AWKWARD_FULL_DAY.proteinG]).toContain(week?.proteinG)
          expect([undefined, null, AWKWARD_FULL_DAY.kcal]).toContain(week?.kcal)
        }
        expect(path.grid.flatMap(({ workouts }) => workouts)).toHaveLength(path.workouts)
        for (const { change } of path.lifts) expect(change).toBeGreaterThanOrEqual(0)
        const { next } = shared.milestones({
          journey: path,
          entries: own,
          phase: 'bulk',
          today: day,
        })
        expect(next?.progress ?? 0).toBeGreaterThanOrEqual(0)
        expect(next?.progress ?? 0).toBeLessThan(1)
        const facts = shared.funFacts({
          journey: path,
          entries: own,
          foodDays,
          foodNames: log.mealItems.map(({ name }) => name),
          foods: [],
          isBarbell: (id) => id === AWKWARD.bench || id === AWKWARD.press,
          timeZone: AWKWARD_ZONE,
          today: day,
        })
        for (const { id, values } of facts) {
          for (const value of Object.values(values)) {
            if (typeof value === 'number') expect(value, id).toSatisfy(Number.isFinite)
          }
        }
      }
    },
  )

  check(
    [
      'nextPlanDay',
      'latestPlanWorkout',
      'cutShort',
      'lastOfPlanDay',
      'doneOn',
      'planItemsFromWorkout',
      'swapCandidates',
      'cardioEnergy',
    ],
    'gives the next workout, a plan and a swap from what was done',
    () => {
      const [day] = all.planDays
      if (day === undefined) expect.fail('No plan day')
      // Yesterday's workout was given up after its warm-up, so its day is still due.
      const givenUp = { ...day, id: 'given up', position: 1 }
      const later = { ...day, id: 'later', position: 2 }
      const workouts = all.workouts.map((workout) =>
        workout.localDate === YESTERDAY ? { ...workout, planDayId: givenUp.id } : workout,
      )
      expect(shared.nextPlanDay([day, givenUp, later], workouts, all.slots, all.sets)).toBe(givenUp)
      expect(shared.lastOfPlanDay(entries, day.id)?.workout.localDate).toBe(addDays(TODAY, -2))
      expect(shared.doneOn(entries, addDays(TODAY, -2))).not.toBeNull()
      expect(shared.doneOn(entries, YESTERDAY)).toBeNull()
      for (const { id } of all.workouts) {
        const slots = all.slots.filter(({ workoutId }) => workoutId === id)
        const own = all.sets.filter(({ workoutId }) => workoutId === id)
        const items = shared.planItemsFromWorkout(slots, own)
        expect(items.reduce((sum, { targetSets }) => sum + targetSets, 0)).toBe(
          own.filter(isWorking).length,
        )
        const bouts = own.filter(({ exerciseId }) => exerciseId === AWKWARD.treadmill)
        const burnt = shared.cardioEnergy(bouts, shared.bodyWeightOn(all.weighIns, TODAY))
        if (bouts.length > 0) expect(burnt?.kcal).toBeGreaterThan(0)
      }
      const inWorkout = new Set<string>(Object.values(AWKWARD))
      for (const exercise of lifted) {
        const secondaryMuscles = [...(muscles.get(exercise.id)?.secondaryMuscles ?? [])]
        const offered = shared.swapCandidates({
          exercise: { ...exercise, secondaryMuscles },
          library: BUILT_IN_EXERCISES,
          inWorkout,
          lastTrained: new Map(),
        })
        for (const { id } of offered) expect(inWorkout.has(id)).toBe(false)
      }
    },
  )
})

describe('eating and body weight', () => {
  const weights = shared.dailyWeights(all.weighIns)

  check(
    [
      ...(['fullDays', 'maintenanceEnergy', 'measuredMaintenance', 'weekendProtein'] as const),
      ...(['energyCalibration', 'weightRate', 'nutritionTotals', 'mainMealCount'] as const),
    ],
    'averages what was eaten over full days only',
    () => {
      const foodDays = foodDaysOf(all)
      const { full, partialDays } = shared.fullDays(foodDays)
      expect(partialDays).toBe(foodDays.filter(({ meals }) => meals === 1).length)
      for (const day of full) expect(day).toMatchObject(AWKWARD_FULL_DAY)

      const { body, food } = factsOf(all, TODAY)
      expect(body.maintenance).toMatchObject({ value: { intakeKcal: AWKWARD_FULL_DAY.kcal } })
      const { proteinG } = AWKWARD_FULL_DAY
      expect(food.weekendProtein).toMatchObject({
        value: { weekendG: proteinG, weekdayG: proteinG },
      })
      const measured = shared.measuredMaintenance({
        today: TODAY,
        weights,
        ...all,
        items: all.mealItems,
        corrections: [],
      })
      expect(measured?.kcal).toBeGreaterThan(AWKWARD_FULL_DAY.kcal - 500)
      // A gain on a cut, with the target eaten: the log is not what is missing.
      const calibration = shared.energyCalibration({
        today: TODAY,
        weights,
        foodDays: foodDays.filter(({ localDate }) => localDate >= addDays(TODAY, -21)),
        kcalTarget: AWKWARD_FULL_DAY.kcal,
        phase: 'cut',
        targetsSince: firstDay,
      })
      expect(calibration).toMatchObject({ kind: 'change', averageKcal: AWKWARD_FULL_DAY.kcal })
    },
  )

  check(
    ['intakeCheck', 'foodCheck'],
    'judges protein by full days, and by a partial day only once it met the target',
    () => {
      const days = foodDaysOf(all).filter(({ localDate }) => localDate >= addDays(TODAY, -14))
      const { proteinG, kcal } = AWKWARD_FULL_DAY
      const lunches = days.filter(({ meals }) => meals === 1)
      expect(lunches).toHaveLength(4)
      const check = shared.intakeCheck(days, { proteinG, kcal })
      expect(check).toMatchObject({ proteinMetDays: 10, proteinDays: 10, leftOut: lunches })
      expect(check.full).toMatchObject({ averageProteinG: proteinG, kcalVsTarget: 0 })
      const low = shared.intakeCheck(days, { proteinG: 40, kcal })
      expect(low).toMatchObject({ proteinMetDays: 14, proteinDays: 14, leftOut: [] })
      expect(low.full.averageProteinG).toBe(proteinG)
    },
  )

  check(
    ['weightTrend', 'weeklyRate', 'weeklyAverages', 'weighInsNeeded', 'dailyWeights'],
    'follows the weight across days without a weigh-in',
    () => {
      for (const { averageKg } of shared.weightTrend(weights)) expect(averageKg).toBeGreaterThan(59)
      expect(shared.weighInsNeeded(weights)).toBe(0)
      expect(shared.weeklyRate(weights)?.kgPerWeek).toBeCloseTo(0.28, 1)
      for (const { changeKg } of shared.weeklyAverages(weights, 4)) {
        expect(changeKg).toBeCloseTo(0.28, 0)
      }
    },
  )

  check(['weighInOverdue'], 'never holds two weights of one week too old', () => {
    for (const [index, { localDate }] of weights.entries()) {
      const next = weights[index + 1]
      if (next === undefined) continue
      const gap = shared.daysBetween(localDate, next.localDate)
      expect(shared.weighInOverdue(localDate, next.localDate), localDate).toBe(gap > 7)
    }
  })

  check(
    ['weightGoalProgress', 'latestWeightGoal'],
    'counts down to a goal weight on every day, and never names a month that has passed',
    () => {
      const start = weights[0]?.weightKg ?? expect.fail('No weigh-in')
      const goals = [-3, 1, 5].map((change) => ({ goalKg: start + change, startKg: start }))
      const kinds = new Set<string>()
      for (const today of [...days, addDays(TODAY, 30)]) {
        const known = shared.dailyWeights(awkwardLog(today).weighIns)
        const averageKg = shared.weightTrend(known).at(-1)?.averageKg
        for (const goal of goals) {
          const progress = shared.weightGoalProgress(goal, known, today)
          if (averageKg === undefined) {
            expect(progress, today).toBeNull()
            continue
          }
          const leftKg = Math.abs(goal.goalKg - averageKg)
          if (progress?.kind !== 'left') continue
          expect(Math.abs(progress.leftKg - leftKg), today).toBeLessThanOrEqual(0.051)
          kinds.add(progress.arrival.kind)
          if (progress.arrival.kind !== 'month') continue
          expect(progress.arrival.month >= `${today.slice(0, 7)}-01`, today).toBe(true)
          expect(shared.daysBetween(today, progress.arrival.month)).toBeLessThanOrEqual(365)
          // The weight rises throughout, so only a goal above it gets a month.
          expect(goal.goalKg, today).toBeGreaterThan(goal.startKg)
        }
      }
      expect(kinds).toEqual(new Set(['fewWeighIns', 'month', 'notCloser', 'overdue']))
    },
  )

  check(
    ['farFromAverage'],
    'asks about a mistyped digit on any day, never about a real one',
    () => {
      for (const day of weights) {
        const { localDate, weightKg } = day
        expect(shared.farFromAverage(weights, day), localDate).toBeNull()
        for (const slip of [-10, 10]) {
          const typed = { localDate, weightKg: weightKg + slip }
          expect(shared.farFromAverage(weights, typed), localDate).not.toBeNull()
        }
      }
    },
  )

  check(
    ['targetRange', 'journey'],
    'draws one target range on the weight page and since day one, over the last weeks',
    () => {
      for (const day of days) {
        const log = awkwardLog(day)
        const own = shared.dailyWeights(log.weighIns)
        const path = shared.journey({
          today: day,
          entries: entriesOf(log),
          lifts: [],
          weights: own,
          foodDays: [],
          proteinTargetG: null,
        })
        const range = shared.targetRange(shared.weightTrend(own), 'bulk')
        expect(shared.targetRange(path?.weight?.trend ?? [], 'bulk'), day).toEqual(range)
        const [start, end] = range
        if (start === undefined || end === undefined) continue
        expect(daysBetween(start.localDate, end.localDate), day).toBeLessThanOrEqual(28)
        expect(end.localDate, day).toBe(own.at(-1)?.localDate)
      }
    },
  )

  check(
    ['usualBreakfast', 'usualBreakfastFoods', 'habitualFoods', 'pastFoods', 'repeatOffer'],
    'knows the usual food although some days hold one meal',
    () => {
      const items = all.mealItems
      expect(shared.usualBreakfastFoods({ today: TODAY, ...all, items })).toMatchObject([
        { name: 'Roti canai' },
      ])
      const dayOf = new Map(all.meals.map(({ id, localDate }) => [id, localDate]))
      const eaten = items.map((item) => ({ ...item, localDate: dayOf.get(item.mealId) ?? TODAY }))
      const habitFoods = shared.habitualFoods(eaten, TODAY)
      expect(habitFoods).toHaveLength(3)
      const yesterday = all.meals
        .filter(({ localDate }) => localDate === YESTERDAY)
        .map((meal) => ({ meal, items: items.filter(({ mealId }) => mealId === meal.id) }))
      const offer = (mealType: 'breakfast' | 'lunch') =>
        shared.repeatOffer({ yesterday, today: [], habitFoods, mealType })
      expect(offer('lunch')).not.toBeNull()
      expect(offer('breakfast')).toBeNull()
    },
  )

  check(
    ['proteinAfterSession', 'proteinNudge', 'proteinNudgeEndHour'],
    'asks for protein after working sets, not after a warm-up',
    () => {
      for (const { id } of all.workouts) {
        const own = all.sets.filter(({ workoutId }) => workoutId === id)
        const working = withoutWarmUps(own).length
        const endHour = shared.proteinNudgeEndHour({
          ...all,
          today: TODAY,
          timeZone: AWKWARD_ZONE,
          corrections: [],
        })
        const input = { sets: own, eatenG: 45, targetG: 130, hour: 20 }
        const enough = working >= domainConfig.proteinAfterSession.minWorkingSets
        const nudge = enough ? { gapG: 85, workingSets: working } : null
        expect(shared.proteinAfterSession(input)).toEqual(nudge)
        expect(shared.proteinNudge({ ...input, endHour, workoutRunning: false })).toEqual(nudge)
      }
    },
  )
})

describe('a newer, partial record', () => {
  const before = awkwardLog(addDays(YESTERDAY, -1))

  check(
    [
      ...([
        'knownFacts',
        'gainVerdict',
        'measurementHistory',
        'trainingDays',
        'startTime',
      ] as const),
      ...(['restGaps', 'restHabit', 'liftPace'] as const),
    ],
    'takes no learned fact away',
    () => {
      const statuses = (log: Log) =>
        Object.values(factsOf(log, TODAY)).flatMap((group) =>
          Object.entries<{ status: string }>(group).map(([name, { status }]) => ({ name, status })),
        )
      expect(statuses(before).every(({ status }) => status === 'known')).toBe(true)
      expect(statuses(all)).toEqual(statuses(before))
    },
  )

  check(
    ['plateauVerdict', 'planSetAdvice', 'progressionFor', 'lowMuscle'],
    'changes no advice on training',
    () => {
      const adviceOf = (log: Log) => ({
        plateaus: lifted.map((exercise) => verdictOf(log, exercise, TODAY)?.advice),
        plan: loaded.map(({ muscle, id }) =>
          muscle === 'full_body'
            ? null
            : shared.planSetAdvice({
                ...log,
                muscle,
                exerciseId: id,
                addSets: 2,
                from: addDays(TODAY, -20),
                to: TODAY,
              }),
        ),
        progressions: lifted.map((exercise) =>
          shared.progressionFor({
            ...exercise,
            performances: performances(log, exercise.id, addDays(TODAY, 1)).map(({ sets }) => sets),
            range,
            topWorkouts: 2,
          }),
        ),
        low: shared.lowMuscle({ ...log, muscles, today: TODAY }),
      })
      expect(adviceOf(all)).toEqual(adviceOf(before))
    },
  )
})

describe('a set added to a finished workout later', () => {
  check(['loggedLaterAt'], 'keeps its length and adds no rest', () => {
    const later: WorkoutSet[] = all.workouts.flatMap((workout) => {
      const own = all.sets.filter(({ workoutId }) => workoutId === workout.id)
      const last = own.findLast(({ completedAt }) => completedAt !== null)
      if (last === undefined) return []
      const completedAt = shared.loggedLaterAt(workout, own, last)
      return [{ ...last, id: `${last.id} later`, position: last.position + 1, completedAt }]
    })
    expect(later.length).toBeGreaterThan(10)
    const read = (sets: WorkoutSet[]) => {
      const entries = shared.summarizeHistory({ ...all, sets, load })
      return {
        lengths: entries.map(({ summary }) => summary.durationS),
        rests: shared.restGaps({
          entries,
          exerciseRestS: () => 90,
          planRests: [],
          timeZone: AWKWARD_ZONE,
        }),
      }
    }
    expect(read([...all.sets, ...later])).toEqual(read(all.sets))
  })
})

describe('a workout logged afterwards', () => {
  check(['hasClock', 'startTime'], 'has no part in the usual start time', () => {
    const read = (workouts: Log['workouts']) =>
      shared.startTime({
        entries: shared.summarizeHistory({ ...all, workouts, load }),
        timeZone: AWKWARD_ZONE,
      })
    const timed = all.workouts.slice(0, -3)
    const last = all.workouts.slice(-3)
    const later = last.map((workout) => ({ ...workout, endedAt: workout.startedAt }))
    expect(later.some(shared.hasClock)).toBe(false)
    expect(read(all.workouts)).not.toEqual(read(timed))
    expect(read([...timed, ...later])).toEqual(read(timed))
  })
})

describe('the list of rules', () => {
  // Exports that take no part of the log: they work on one value, text or
  // choice, on a plan or template, or on the network protocol. A new export
  // belongs in a check above when it reads workouts, sets, meals, weigh-ins or
  // measurements, or what a rule worked out from them.
  const notRules: readonly (keyof typeof shared)[] = [
    // Dates, times, units and steppers.
    ...(['addDays', 'daysBetween', 'weekDates', 'toLocalDate', 'localHour', 'instantAt'] as const),
    ...([
      'dateFormat',
      'reportDate',
      'reportWeekStart',
      'toKg',
      'fromKg',
      'displayWeight',
      'displayWeightUp',
    ] as const),
    ...(['stepToGrid', 'formatClock', 'clockDigits', 'parseClock', 'stepClock'] as const),
    ...(['distanceUnitFor', 'fromMeters', 'toMeters', 'stepDistance', 'stepLevel'] as const),
    ...(['stepCardioExtra', 'parseCardioExtra', 'nextStepChoice'] as const),
    // Food names and table ids.
    ...(['foodKey', 'currentEntryId', 'entryIdsOf'] as const),
    // Settings, targets and a user's stored choices.
    ...(['isLive', 'latestLive', 'latestLiveBy'] as const),
    ...(['weightStepFor', 'latestWeightSteps', 'latestProgressionSetting'] as const),
    ...([
      'latestBarWeights',
      'exerciseBar',
      'availablePlates',
      'platesPerSide',
      'firstWeightKg',
    ] as const),
    ...(['latestCorrections', 'withCorrection', 'dismissedThisWeek', 'suggestsPlateau'] as const),
    ...(['estimateTargets', 'targetFromMaintenance', 'dailyProteinG', 'targetRate'] as const),
    ...(['suggestedGoalKg'] as const),
    ...(['rateStatus', 'currentLighterWeek', 'newLighterWeek'] as const),
    ...(['lighterSets', 'groupsAllowAi'] as const),
    // One day's or one set's figures against a limit.
    ...(['energyBalance', 'energyVerdict', 'proteinPace', 'proteinMet', 'proteinReached'] as const),
    ...(['onTargetDay', 'muscleZone', 'muscleHeat'] as const),
    ...(['setFitsLogType', 'cardioMet', 'standingLift', 'liftPercentile'] as const),
    'nextPlace',
    'takesSetsOf',
    ...(['workoutRunning', 'restSeconds', 'restState', 'adjustRestEnd', 'warmUpRestS'] as const),
    // Exercises, plans, templates and the order of slots.
    ...(['builtInId', 'exerciseLogType', 'exerciseMuscles', 'loadRules', 'searchByName'] as const),
    ...(['planTemplateWeeklySets', 'planTemplateEquipment', 'estimateDurationS'] as const),
    ...(['supersetBlocks', 'supersetLabels', 'supersetMembers', 'supersetValue'] as const),
    ...(['sharedValueChanges', 'linkWithNext', 'unlinkFromNext', 'linkedWithNext'] as const),
    ...(['itemsInProgress'] as const),
    ...(['moveItem', 'movePlanDay', 'pickFunFact', 'fillFacts', 'referenceIssues'] as const),
    // One meal, photo estimate or food entry.
    ...(['mealTypeAt', 'mealTimeOn', 'movedMealTime', 'scalePortion'] as const),
    ...(['reestimatedFigures', 'per100G'] as const),
    ...(['portionOf', 'portionGrams', 'oilSauceKcal', 'spreadKcal', 'resolveEstimate'] as const),
    ...(['withFoodEdits', 'withLibraryPortions', 'visionReplyIssues'] as const),
    ...(['foodLibrary', 'currentFoods', 'suggestGapFoods'] as const),
    ...(['searchFoods', 'searchPastFoods'] as const),
    // One body scan against another, and the sites measured last.
    ...(['compositionChange', 'usualSites', 'bodyWeightOn'] as const),
    // IDs, headers and reply schemas made for a request.
    ...(['uuidv7', 'tokenHeaderValue', 'tokenFromHeader', 'builtInExerciseCues'] as const),
    ...(['plateauAnalysisReplySchema', 'weeklyReportReplySchema'] as const),
  ]

  it('has every rule of the package', () => {
    const exported = Object.entries(shared)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name)
    const listed = new Set<string>([...checked, ...notRules])
    expect(exported.filter((name) => !listed.has(name))).toEqual([])
    expect(notRules.filter((name) => checked.has(name))).toEqual([])
  })
})
