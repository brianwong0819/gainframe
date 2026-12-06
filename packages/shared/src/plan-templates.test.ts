import { describe, expect, it } from 'vitest'

import { BUILT_IN_EXERCISES, builtInId } from './built-in-exercises.ts'
import { domainConfig } from './config.ts'
import { planTemplateEquipment, planTemplateWeeklySets } from './domain/plan-template.ts'
import { PLAN_TEMPLATES } from './plan-templates.ts'
import { type PlanTemplate, planTemplateSchema } from './schemas/plan-template.ts'

const library = new Map(BUILT_IN_EXERCISES.map((exercise) => [exercise.id, exercise]))
const { effective, target, high } = domainConfig.muscleVolume.zones
const mainGroups = ['chest', 'back', 'shoulders', 'quads', 'hamstrings'] as const

describe('PLAN_TEMPLATES', () => {
  it('matches the template schema', () => {
    for (const template of PLAN_TEMPLATES) {
      expect(planTemplateSchema.safeParse(template).error, template.id).toBeUndefined()
    }
  })

  it('has unique IDs and names', () => {
    for (const key of ['id', 'nameZh', 'nameEn'] as const) {
      const values = new Set(PLAN_TEMPLATES.map((template) => template[key]))
      expect(values.size).toBe(PLAN_TEMPLATES.length)
    }
  })

  it('uses only built-in exercises, each at most once a day', () => {
    for (const template of PLAN_TEMPLATES) {
      for (const day of template.days) {
        const ids = day.items.map((item) => item.exerciseId)
        expect(new Set(ids).size, `${template.id} ${day.nameEn}`).toBe(ids.length)
        for (const id of ids) expect(library.has(id), `${template.id} ${id}`).toBe(true)
      }
    }
  })

  it('gives every day both names and the reasons in both languages', () => {
    for (const template of PLAN_TEMPLATES) {
      expect(template.whyZh.length, template.id).toBe(template.whyEn.length)
      expect(new Set(template.days.map((day) => day.nameZh)).size).toBe(template.days.length)
      expect(new Set(template.days.map((day) => day.nameEn)).size).toBe(template.days.length)
    }
  })

  it('opens each day with a compound exercise', () => {
    for (const template of PLAN_TEMPLATES) {
      for (const day of template.days) {
        const first = day.items[0]
        expect(
          first && library.get(first.exerciseId)?.mechanic,
          `${template.id} ${day.nameEn}`,
        ).toBe('compound')
      }
    }
  })

  it('reaches the effective band for the main groups, the target zone past beginner, and never past high', () => {
    for (const template of PLAN_TEMPLATES) {
      const weekly = planTemplateWeeklySets(template)
      const floor = template.level === 'beginner' ? effective : target
      for (const muscle of mainGroups) {
        expect(weekly[muscle], `${template.id} ${muscle}`).toBeGreaterThanOrEqual(floor)
      }
      for (const [muscle, sets] of Object.entries(weekly)) {
        expect(sets, `${template.id} ${muscle}`).toBeLessThanOrEqual(high)
      }
    }
  })
})

describe('planTemplateWeeklySets', () => {
  const template: PlanTemplate = {
    id: 'test',
    split: 'full_body',
    level: 'beginner',
    goal: 'hypertrophy',
    daysPerWeek: 3,
    nameZh: '测试',
    nameEn: 'Test',
    suitsZh: '测试',
    suitsEn: 'Test',
    whyZh: ['测试'],
    whyEn: ['Test'],
    days: [
      {
        nameZh: 'A',
        nameEn: 'A',
        items: [
          // Barbell bench press: chest, with triceps and shoulders secondary.
          { exerciseId: builtInId(1), targetSets: 3, repsMin: 6, repsMax: 8 },
        ],
      },
      { nameZh: 'B', nameEn: 'B', items: [] },
    ],
  }

  it('counts secondary muscles at their share and scales the rotation to the week', () => {
    const weekly = planTemplateWeeklySets(template)
    // Three sets per two-day rotation, trained three times a week.
    expect(weekly.chest).toBe(4.5)
    expect(weekly.triceps).toBe(4.5 * domainConfig.muscleVolume.secondaryShare)
    expect(weekly.quads).toBe(0)
  })

  it('lists the equipment once, without bodyweight', () => {
    expect(planTemplateEquipment(template)).toEqual(['barbell'])
  })
})
