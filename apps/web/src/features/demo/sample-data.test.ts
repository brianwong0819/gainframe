import {
  addDays,
  bodyMeasurementSchema,
  bodyMetricSchema,
  dailyWeights,
  fillFacts,
  gainVerdict,
  localDateSchema,
  localeSchema,
  mealItemSchema,
  mealSchema,
  planDaySchema,
  planItemSchema,
  planSchema,
  plateauAnalysisRowSchema,
  profileSchema,
  referenceIssues,
  reportWeekStart,
  SAMPLE_COACH_TURN,
  toLocalDate,
  usualBreakfastFoods,
  weeklySummaryRowSchema,
  weightGoalSchema,
  workoutExerciseSchema,
  workoutSchema,
  workoutSetSchema,
} from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { demoConfig, demoData } from './sample-data'

const TIME_ZONE = 'Asia/Kuala_Lumpur'
// A Wednesday, 15:20 in Kuala Lumpur.
const NOW = new Date('2026-12-09T07:20:00.000Z')
const TODAY = localDateSchema.parse('2026-12-09')

const data = demoData({ now: NOW, timeZone: TIME_ZONE, locale: 'zh' })

describe('demoData', () => {
  it('writes rows every synced schema accepts, unsynced and live', () => {
    const schemas = {
      plans: planSchema,
      planDays: planDaySchema,
      planItems: planItemSchema,
      workouts: workoutSchema,
      workoutExercises: workoutExerciseSchema,
      workoutSets: workoutSetSchema,
      meals: mealSchema,
      mealItems: mealItemSchema,
      profiles: profileSchema,
      bodyMetrics: bodyMetricSchema,
      bodyMeasurements: bodyMeasurementSchema,
      weightGoals: weightGoalSchema,
      weeklySummaries: weeklySummaryRowSchema,
      plateauAnalyses: plateauAnalysisRowSchema,
    }
    for (const [table, schema] of Object.entries(schemas)) {
      const rows: unknown[] = data[table as keyof typeof schemas]
      expect(rows.length, table).toBeGreaterThan(0)
      for (const row of rows) expect(schema.safeParse(row).success, table).toBe(true)
    }
    // Coach turns stay on the device (ADR-0012), so they carry no sync fields.
    const { coachTurns, ...synced } = data
    expect(coachTurns.length).toBe(1)
    const all = Object.values(synced).flatMap(
      (rows: readonly { id: string; userId: string | null; deletedAt: string | null }[]) => rows,
    )
    expect(all.every((row) => row.userId === null && row.deletedAt === null)).toBe(true)
    expect(new Set(all.map(({ id }) => id)).size).toBe(all.length)
  })

  it('dates every row on its local day and nothing after now', () => {
    for (const workout of data.workouts) {
      expect(workout.localDate).toBe(toLocalDate(workout.startedAt, TIME_ZONE))
      expect(workout.localDate < TODAY).toBe(true)
      expect(workout.endedAt).not.toBeNull()
    }
    for (const meal of data.meals) {
      expect(meal.localDate).toBe(toLocalDate(meal.eatenAt, TIME_ZONE))
      expect(Date.parse(meal.eatenAt)).toBeLessThanOrEqual(NOW.getTime())
    }
    expect(
      data.meals.filter((meal) => meal.localDate === TODAY).map((meal) => meal.mealType),
    ).toEqual(['breakfast', 'lunch'])
    expect(data.bodyMetrics.at(-1)?.localDate).toBe(TODAY)
    expect(data.workouts).toHaveLength(demoConfig.weeks * 3)
  })

  it('starts on the same day count whichever weekday it is loaded', () => {
    // The intro page quotes day 56 of "Since day one" (M7-09).
    for (let offset = 0; offset < 7; offset += 1) {
      const now = new Date(NOW.getTime() + offset * 24 * 60 * 60 * 1000)
      const today = toLocalDate(now.toISOString(), TIME_ZONE)
      const sample = demoData({ now, timeZone: TIME_ZONE, locale: 'zh' })
      const first = sample.workouts.map(({ localDate }) => localDate).toSorted()[0]
      const days = (Date.parse(today) - Date.parse(first ?? today)) / (24 * 60 * 60 * 1000)
      expect(days + 1).toBe(demoConfig.weeks * 7)
      expect(sample.workouts).toHaveLength(demoConfig.weeks * 3)
    }
  })

  it('has a usual breakfast to learn whichever weekday it is loaded', () => {
    for (let offset = 0; offset < 7; offset += 1) {
      const now = new Date(NOW.getTime() + offset * 24 * 60 * 60 * 1000)
      const today = toLocalDate(now.toISOString(), TIME_ZONE)
      const { meals, mealItems } = demoData({ now, timeZone: TIME_ZONE, locale: 'zh' })
      const foods = usualBreakfastFoods({ today, meals, items: mealItems })
      expect(foods.map(({ name }) => name)).toEqual(['燕麦牛奶香蕉'])
    }
  })

  it('misses the protein target clearly on two recent days', () => {
    const protein = new Map<string, number>()
    for (const { id, localDate } of data.meals) {
      const eaten = data.mealItems
        .filter(({ mealId }) => mealId === id)
        .reduce((sum, item) => sum + item.proteinG, 0)
      protein.set(localDate, (protein.get(localDate) ?? 0) + eaten)
    }
    const recent = Array.from({ length: 14 }, (_, index) => addDays(TODAY, -index - 1))
    const short = recent.filter((date) => (protein.get(date) ?? 0) < 100)
    expect(short).toEqual(demoConfig.shortDaysAgo.map((daysAgo) => addDays(TODAY, -daysAgo)))
  })

  it('has a gain that reads as muscle whichever weekday it is loaded', () => {
    for (let offset = 0; offset < 7; offset += 1) {
      const now = new Date(NOW.getTime() + offset * 24 * 60 * 60 * 1000)
      const today = toLocalDate(now.toISOString(), TIME_ZONE)
      const { bodyMeasurements, bodyMetrics } = demoData({
        now,
        timeZone: TIME_ZONE,
        locale: 'zh',
      })
      expect(
        gainVerdict({
          today,
          measurements: bodyMeasurements,
          weights: dailyWeights(bodyMetrics),
        }),
      ).toMatchObject({ status: 'known', value: { verdict: 'muscle' } })
    }
  })

  it('stores last week report with every reference in its snapshot and a weight change in range', () => {
    const [weekly] = data.weeklySummaries
    expect(weekly?.weekStart).toBe(reportWeekStart(TODAY))
    const facts = weekly?.snapshot.facts ?? {}
    for (const text of Object.values(weekly?.report ?? {})) {
      expect(referenceIssues(text.summary, facts)).toEqual([])
      expect(referenceIssues(text.next, facts)).toEqual([])
    }
    expect(facts.workouts?.value).toBe(3)
    const change = facts.weight_change_pct?.value ?? Number.NaN
    expect(change).toBeGreaterThanOrEqual(facts.target_rate_min_pct?.value ?? Number.NaN)
    expect(change).toBeLessThanOrEqual(facts.target_rate_max_pct?.value ?? Number.NaN)
  })

  it('has a report for every full week of the log, newest first, with text for last week only', () => {
    const weeks = data.weeklySummaries.map(({ weekStart }) => weekStart)
    expect(weeks).toEqual(weeks.map((_, index) => addDays(reportWeekStart(TODAY), -7 * index)))
    expect(weeks.length).toBeGreaterThanOrEqual(6)
    expect(data.weeklySummaries.map(({ report }) => report !== null)).toEqual(
      weeks.map((_, index) => index === 0),
    )
    for (const { snapshot } of data.weeklySummaries) {
      expect(snapshot.facts.logged_days?.value, snapshot.weekStart).toBe(7)
    }
  })

  it('stalls the bench press alone, with an analysis that matches the rule advice', () => {
    const [analysis] = data.plateauAnalyses
    expect(data.plateauAnalyses).toHaveLength(1)
    expect(analysis?.snapshot.advice).toBe('moreSets')
    const facts = analysis?.snapshot.facts ?? {}
    for (const text of Object.values(analysis?.analysis ?? {})) {
      expect(referenceIssues(text.why, facts)).toEqual([])
      expect(referenceIssues(text.next, facts)).toEqual([])
    }
    expect(facts.sets_week_chest?.value).toBeLessThan(facts.zone_target_min?.value ?? 0)
  })

  it("answers the coach question with last week's figures, in both languages", () => {
    const [turn] = data.coachTurns
    expect(data.coachTurns).toHaveLength(1)
    expect(turn?.status).toBe('answered')
    expect(turn?.answer).not.toMatch(/[{}]/)
    const facts = data.weeklySummaries[0]?.snapshot.facts ?? {}
    for (const { answer } of [SAMPLE_COACH_TURN.zh, SAMPLE_COACH_TURN.en]) {
      expect(referenceIssues(answer, facts)).toEqual([])
    }
  })

  // Builds the sample 68 times, about 3.5 s alone and over the 5 s default on
  // CI's shared runner.
  it(
    'keeps the report and the plateau true on whichever day and hour it is loaded',
    { timeout: 30_000 },
    () => {
      for (let hours = 0; hours < 14 * 24; hours += 5) {
        const now = new Date(NOW.getTime() + hours * 3600 * 1000)
        const sample = demoData({ now, timeZone: TIME_ZONE, locale: 'en' })
        const facts = sample.weeklySummaries[0]?.snapshot.facts ?? {}
        const label = now.toISOString()
        expect(facts.workouts?.value, label).toBe(3)
        const change = facts.weight_change_pct?.value ?? Number.NaN
        expect(change, label).toBeGreaterThanOrEqual(facts.target_rate_min_pct?.value ?? Number.NaN)
        expect(change, label).toBeLessThanOrEqual(facts.target_rate_max_pct?.value ?? Number.NaN)
        expect(facts.on_target_days?.value, label).toBeGreaterThanOrEqual(3)
        const [analysis] = sample.plateauAnalyses
        expect(analysis?.snapshot.advice, label).toBe('moreSets')
        const plateau = analysis?.snapshot.facts ?? {}
        // "Body weight is rising as planned."
        const rate = plateau.weight_change_pct_week?.value ?? Number.NaN
        expect(rate, label).toBeGreaterThanOrEqual(plateau.target_rate_min_pct?.value ?? Number.NaN)
        expect(rate, label).toBeLessThanOrEqual(plateau.target_rate_max_pct?.value ?? Number.NaN)
        for (const text of Object.values(analysis?.analysis ?? {})) {
          expect(referenceIssues(text.why, plateau), label).toEqual([])
        }
      }
    },
  )

  it('reads naturally once the figures are filled in, without a unit twice', () => {
    const texts = [
      ...Object.entries(data.weeklySummaries[0]?.report ?? {}).flatMap(([locale, text]) =>
        [text.summary, text.next].map((part) => ({
          locale,
          part,
          facts: data.weeklySummaries[0]?.snapshot.facts,
        })),
      ),
      ...Object.entries(data.plateauAnalyses[0]?.analysis ?? {}).flatMap(([locale, text]) =>
        [text.why, text.next].map((part) => ({
          locale,
          part,
          facts: data.plateauAnalyses[0]?.snapshot.facts,
        })),
      ),
    ]
    for (const { locale, part, facts } of texts) {
      const filled = fillFacts(part, facts ?? {}, localeSchema.parse(locale)) ?? ''
      expect(filled, part).not.toMatch(/(组|天|次训练|周|次) ?(组|天|次|周)/)
      expect(filled, part).not.toMatch(
        /\b(sets|days|workouts|weeks|times) (sets|days|workouts|weeks|times)\b/,
      )
    }
  })

  it('names the plan and the foods in the chosen language', () => {
    const english = demoData({ now: NOW, timeZone: TIME_ZONE, locale: 'en' })
    expect(data.plans[0]?.name).toBe('新手全身 A/B')
    expect(english.plans[0]?.name).toBe('Beginner full body A/B')
    expect(english.mealItems.every(({ name }) => /^[\x20-\x7e]+$/.test(name))).toBe(true)
  })
})
