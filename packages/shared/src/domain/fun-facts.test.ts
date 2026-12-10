import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES } from '../built-in-exercises.ts'
import { funFactReferences } from '../config.ts'
import { type LocalDate, localDateSchema } from '../schemas/row.ts'
import type { Workout, WorkoutExercise, WorkoutSet } from '../schemas/workout.ts'
import type { FunFact, FunFactInput } from './fun-fact-kit.ts'
import { FUN_FACT_TEMPLATES, funFacts, pickFunFact } from './fun-facts.ts'
import { platesPerSide } from './fun-facts-training.ts'
import { journey, type JourneyFoodDay } from './journey.ts'
import { addDays } from './nutrition.ts'
import { loadRules } from './workout.ts'
import { strengthHistory, summarizeHistory } from './workout-summary.ts'

const date = (text: string) => localDateSchema.parse(text)
const row = {
  userId: null,
  createdAt: '2026-09-01T10:00:00.000Z',
  updatedAt: '2026-09-01T10:00:00.000Z',
  deletedAt: null,
}
const exercise = (nameEn: string) => {
  const found = BUILT_IN_EXERCISES.find((each) => each.nameEn === nameEn)
  if (found === undefined) throw new Error(nameEn)
  return found
}
const squat = exercise('Back squat')
const bench = exercise('Barbell bench press')
const pullUp = exercise('Pull-up')
const barbells = new Set([squat.id, bench.id])

let nextId = 0
const uuid = () => {
  nextId += 1
  return `01960000-0000-7000-8000-${String(nextId).padStart(12, '0')}`
}

interface Session {
  day: LocalDate
  // The start in UTC, as "HH:MM"; Kuala Lumpur is eight hours ahead.
  start?: string
  minutes?: number
  // Seconds between sets; 120 by default.
  restS?: number
  // Exercise, weight, reps: three working sets each, two minutes apart.
  lifts: readonly (readonly [string, number, number])[]
}

const REST_S = 120

function training(sessions: readonly Session[]) {
  const workouts: Workout[] = []
  const slots: WorkoutExercise[] = []
  const sets: WorkoutSet[] = []
  for (const session of sessions) {
    const startedAt = Date.parse(`${session.day}T${session.start ?? '11:00'}:00.000Z`)
    const workout: Workout = {
      ...row,
      id: uuid(),
      startedAt: new Date(startedAt).toISOString(),
      endedAt: new Date(startedAt + (session.minutes ?? 25) * 60_000).toISOString(),
      planDayId: null,
      localDate: session.day,
      note: null,
      restStartedAt: null,
      restEndsAt: null,
    }
    workouts.push(workout)
    let done = 0
    session.lifts.forEach(([exerciseId, weightKg, reps], position) => {
      const slot: WorkoutExercise = {
        ...row,
        id: uuid(),
        workoutId: workout.id,
        exerciseId,
        position,
        supersetGroup: null,
        note: null,
        repsMin: null,
        repsMax: null,
        restS: null,
        planNote: null,
      }
      slots.push(slot)
      for (let index = 0; index < 3; index += 1) {
        sets.push({
          ...row,
          id: uuid(),
          workoutExerciseId: slot.id,
          workoutId: workout.id,
          exerciseId,
          position: index,
          weightKg,
          reps,
          kind: 'working',
          rpe: null,
          completedAt: new Date(
            startedAt + 60_000 + done * (session.restS ?? REST_S) * 1000,
          ).toISOString(),
        })
        done += 1
      }
    })
  }
  const entries = summarizeHistory({ workouts, slots, sets, load: loadRules([]) })
  const lifts = [squat.id, bench.id, pullUp.id].map((exerciseId) => {
    const measure = exerciseId === pullUp.id ? ('reps' as const) : ('e1rm' as const)
    return { exerciseId, measure, points: strengthHistory({ exerciseId, workouts, sets, measure }) }
  })
  return { entries, lifts }
}

interface Fixture {
  today: LocalDate
  sessions: readonly Session[]
  weights?: readonly { localDate: LocalDate; weightKg: number }[]
  foodDays?: readonly JourneyFoodDay[]
  proteinTargetG?: number | null
}

function inputOf(fixture: Fixture): FunFactInput {
  const { entries, lifts } = training(fixture.sessions)
  const path = journey({
    today: fixture.today,
    entries,
    lifts,
    weights: fixture.weights ?? [],
    foodDays: fixture.foodDays ?? [],
    proteinTargetG: fixture.proteinTargetG ?? null,
  })
  if (path === null) throw new Error('no workout')
  return {
    journey: path,
    entries,
    isBarbell: (exerciseId) => barbells.has(exerciseId),
    today: fixture.today,
  }
}

const factOf = (facts: readonly FunFact[], id: string) => facts.find((fact) => fact.id === id)

// Twelve weeks from a Monday, training Monday, Wednesday and Friday at 19:00
// in Kuala Lumpur, for 25 minutes with two-minute rests (one of 95 minutes
// with ten-minute rests): the squat up 2.5 kg and the bench press 1.25 kg each
// workout, a pull-up more every sixth. One workout starts at 21:30 and one
// at 08:40. A daily weigh-in gains 50 g a day; protein is 100 g on training
// days and 70 g on rest days in the first 30 days, then 120 g and 95 g, with
// a 90 g target.
const dayOne = date('2026-09-07')
const today = addDays(dayOne, 83)
const richSessions: Session[] = Array.from({ length: 36 }, (_, index) => ({
  day: addDays(dayOne, Math.floor(index / 3) * 7 + (index % 3) * 2),
  start: index === 5 ? '13:30' : index === 7 ? '00:40' : '11:00',
  minutes: index === 10 ? 95 : 25,
  restS: index === 10 ? 600 : 120,
  lifts: [
    [squat.id, 40 + 2.5 * index, 5],
    [bench.id, 30 + 1.25 * index, 5],
    [pullUp.id, 0, 5 + Math.floor(index / 6)],
  ],
}))
const trainedDays = new Set(richSessions.map(({ day }) => day))
const rich: Fixture = {
  today,
  sessions: richSessions,
  weights: Array.from({ length: 84 }, (_, day) => ({
    localDate: addDays(dayOne, day),
    weightKg: 58 + 0.05 * day,
  })),
  foodDays: Array.from({ length: 84 }, (_, day) => {
    const localDate = addDays(dayOne, day)
    const trained = trainedDays.has(localDate)
    const proteinG = day < 30 ? (trained ? 100 : 70) : trained ? 120 : 95
    return { localDate, meals: 3, proteinG, kcal: 2500 }
  }),
  proteinTargetG: 90,
}
const richFacts = funFacts(inputOf(rich))
const rich_ = (id: string) => factOf(richFacts, id)

// One workout of one set, and nothing else.
const firstDay: Fixture = { today: dayOne, sessions: [{ day: dayOne, lifts: [[squat.id, 40, 5]] }] }
const firstDayFacts = funFacts(inputOf(firstDay))

describe('fun facts', () => {
  it('has unique ids', () => {
    const ids = FUN_FACT_TEMPLATES.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('names a source for every reference a template uses', () => {
    for (const template of FUN_FACT_TEMPLATES) {
      for (const name of template.uses) {
        expect(funFactReferences[name].source.length, `${template.id}: ${name}`).toBeGreaterThan(20)
      }
    }
  })

  it('gives none on a first day with one workout and nothing else', () => {
    expect(firstDayFacts).toEqual([])
  })

  it('keeps every unit grid within the cell limit', () => {
    for (const { graphic, id } of richFacts) {
      if (graphic.kind === 'units') expect(graphic.cells.length, id).toBeLessThanOrEqual(60)
    }
  })
})

describe('body', () => {
  // The first seven days average 58.15 kg; the last seven 62.0 kg.
  const gain = 62 - 58.15

  it('gainWater: the kilograms gained as litres of water', () => {
    expect(rich_('gainWater')?.values).toEqual({ kg: 3.9, litres: 3.9 })
    expect(rich_('gainWater')?.graphic).toEqual({
      kind: 'units',
      shape: 'tall',
      perCell: 1,
      cells: ['accent', 'accent', 'accent', 'soft'],
    })
  })

  it('gainPlate: the heaviest plate the gain outweighs', () => {
    expect(rich_('gainPlate')?.values).toEqual({ kg: Math.round(gain * 10) / 10, plate: 2.5 })
  })

  it('gainEggsPerWeek: the weekly gain in eggs of 50 g', () => {
    const perWeek = gain / (83 / 7)
    expect(rich_('gainEggsPerWeek')?.values).toEqual({
      grams: Math.round(perWeek * 1000),
      eggs: Math.round(((perWeek * 1000) / 50) * 10) / 10,
    })
  })

  it('needs a weight gain', () => {
    const losing = {
      ...rich,
      weights: (rich.weights ?? []).map((each) => ({
        ...each,
        weightKg: 70 - (each.weightKg - 58),
      })),
    }
    const facts = funFacts(inputOf(losing))
    for (const id of ['gainWater', 'gainPlate', 'gainEggsPerWeek', 'strengthOutpacesWeight']) {
      expect(factOf(facts, id), id).toBeUndefined()
    }
  })

  it('strengthOutpacesWeight: lifts that grew faster than the body weight', () => {
    const fact = rich_('strengthOutpacesWeight')
    expect(fact?.values.weight).toBe(Math.round((gain / 58.15) * 100))
    // The squat's estimated 1RM rose from 40 to 127.5 kg: 219 %.
    expect(fact?.values).toMatchObject({ exerciseId: squat.id, lift: 219 })
  })

  it('liftsYourself: a lift that started under the body weight and is now above it', () => {
    expect(rich_('liftsYourself')?.values).toMatchObject({
      exerciseId: squat.id,
      firstKg: 46.7,
      nowKg: 148.8,
      extraKg: Math.round((148.75 - 62) * 10) / 10,
    })
  })
})

describe('strength', () => {
  it('bodyweightMultiple: the heaviest lift over the body weight, then and now', () => {
    expect(rich_('bodyweightMultiple')?.values).toEqual({
      exerciseId: squat.id,
      kg: 148.8,
      ratio: Math.round((148.75 / 62) * 100) / 100,
      firstRatio: Math.round((46.6667 / 58.15) * 100) / 100,
    })
  })

  it('platesAdded: the plates on each side, first time and now', () => {
    expect(rich_('platesAdded')).toMatchObject({
      values: { exerciseId: squat.id, firstKg: 40, nowKg: 127.5, perSideKg: 43.75 },
      graphic: {
        kind: 'plates',
        rows: [
          { label: 'first', kg: 40, plates: [10] },
          { label: 'now', kg: 127.5, plates: [20, 20, 10, 2.5, 1.25] },
        ],
      },
    })
  })

  it('platesPerSide: only weights the standard plates make exactly', () => {
    expect(platesPerSide(20)).toEqual([])
    expect(platesPerSide(62.5)).toEqual([20, 1.25])
    expect(platesPerSide(61)).toBeNull()
    expect(platesPerSide(15)).toBeNull()
  })

  it('biggestGain and doubled: the lift that grew most', () => {
    expect(rich_('biggestGain')?.values).toEqual({
      exerciseId: squat.id,
      percent: 219,
      firstKg: 46.7,
      nowKg: 148.8,
    })
    expect(rich_('doubled')?.values).toMatchObject({ exerciseId: squat.id, times: 3.2 })
  })

  it('moreReps: a bodyweight exercise done for more reps', () => {
    expect(rich_('moreReps')?.values).toEqual({ exerciseId: pullUp.id, first: 5, best: 10 })
  })

  it('records and recentRecords: count the workouts with a record', () => {
    expect(rich_('records')?.values.count).toBeGreaterThanOrEqual(35)
    const recent = rich_('recentRecords')
    // The last 30 days hold weeks 9 to 12: twelve workouts, each heavier than the last.
    expect(recent?.values).toEqual({ withRecord: 12, workouts: 12 })
  })
})

describe('pickFunFact', () => {
  const facts = richFacts.slice(0, 10)
  const ids = facts.map(({ id }) => id)

  it('never picks one of the last eight shown', () => {
    const recent = ids.slice(0, 8)
    for (const random of [0, 0.3, 0.6, 0.99]) {
      expect(recent).not.toContain(pickFunFact(facts, recent, random)?.id)
    }
  })

  it('repeats an older one, never the latest, once every fact was shown', () => {
    const few = facts.slice(0, 3)
    const recent = few.map(({ id }) => id)
    for (const random of [0, 0.5, 0.99]) {
      expect(pickFunFact(few, recent, random)?.id).not.toBe(recent.at(-1))
    }
    expect(pickFunFact(few.slice(0, 1), recent.slice(0, 1), 0.5)?.id).toBe(recent[0])
  })

  it('is null without a fact', () => {
    expect(pickFunFact([], [], 0.5)).toBeNull()
  })
})
