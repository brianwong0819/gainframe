import { BUILT_IN_EXERCISES } from '@gainframe/shared'
import { describe, expect, it } from 'vitest'

import { system } from '../../prompts/exercise-lookup/v1.ts'
import { type LookupReply, lookupReplySchema, lookupResponse } from './lookup.ts'

const library = BUILT_IN_EXERCISES
const machineRowAt = library.findIndex((exercise) => exercise.nameEn === 'Machine row') + 1
const machineRow = library[machineRowAt - 1]
if (machineRow === undefined) throw new Error('the library has no machine row')

const empty: LookupReply = {
  kind: 'unknown',
  builtIn: null,
  builtInName: null,
  nameEn: null,
  nameZh: null,
  muscle: null,
  secondaryMuscles: [],
  equipment: null,
  restS: null,
  cuesEn: [],
  cuesZh: [],
  confidence: 'low',
}

const newRow: LookupReply = {
  ...empty,
  kind: 'new',
  nameEn: 'Chest-supported machine row',
  nameZh: '胸托器械划船',
  muscle: 'back',
  secondaryMuscles: ['biceps', 'back', 'biceps'],
  equipment: 'machine',
  restS: 90,
  cuesEn: ['Keep your chest on the pad', 'Pull your elbows back'],
  cuesZh: ['胸口贴紧靠垫', '手肘往后拉'],
  confidence: 'high',
}

describe('the lookup prompt', () => {
  it('numbers every library exercise from 1 with both names', () => {
    const prompt = system(library)
    expect(prompt).toContain(`${String(machineRowAt)}. Machine row / 器械划船`)
    expect(prompt).toContain(`${String(library.length)}. `)
  })
})

describe('lookupReplySchema', () => {
  const schema = lookupReplySchema(library)

  it('accepts a built-in answer whose number and name agree', () => {
    const reply = {
      ...empty,
      kind: 'builtIn',
      builtIn: machineRowAt,
      builtInName: 'machine row',
      confidence: 'high',
    }
    expect(schema.safeParse(reply).success).toBe(true)
  })

  it('refuses a number that names another exercise, or none', () => {
    const wrongName = { ...empty, kind: 'builtIn', builtIn: 1, builtInName: 'Machine row' }
    const outside = { ...empty, kind: 'builtIn', builtIn: library.length + 1, builtInName: 'x' }
    expect(schema.safeParse(wrongName).error?.issues[0]?.path).toEqual(['builtInName'])
    expect(schema.safeParse(outside).error?.issues[0]?.path).toEqual(['builtIn'])
  })

  it('refuses a new exercise without its muscle, equipment or rest', () => {
    const reply = { ...newRow, muscle: null, equipment: null, restS: null }
    const paths = schema.safeParse(reply).error?.issues.map((issue) => issue.path[0])
    expect(paths).toEqual(['muscle', 'equipment', 'restS'])
  })

  it('refuses a rest the library does not use and a fourth cue', () => {
    expect(schema.safeParse({ ...newRow, restS: 75 }).success).toBe(false)
    expect(schema.safeParse({ ...newRow, cuesEn: ['a', 'b', 'c', 'd'] }).success).toBe(false)
  })
})

describe('lookupResponse', () => {
  it('turns a built-in number into the exercise ID', () => {
    const reply: LookupReply = {
      ...empty,
      kind: 'builtIn',
      builtIn: machineRowAt,
      builtInName: 'Machine row',
      confidence: 'high',
    }
    expect(lookupResponse(reply, library)).toEqual({
      kind: 'builtIn',
      exerciseId: machineRow.id,
      confidence: 'high',
    })
  })

  it('gives the form values of a new exercise, without the main muscle or repeats among the others', () => {
    expect(lookupResponse(newRow, library)).toEqual({
      kind: 'new',
      confidence: 'high',
      exercise: {
        nameEn: 'Chest-supported machine row',
        nameZh: '胸托器械划船',
        muscle: 'back',
        secondaryMuscles: ['biceps'],
        equipment: 'machine',
        defaultRestS: 90,
        cues: { en: newRow.cuesEn, zh: newRow.cuesZh },
      },
    })
  })

  it('gives a full-body exercise no other muscles', () => {
    const answer = lookupResponse({ ...newRow, muscle: 'full_body' }, library)
    expect(answer.kind === 'new' && answer.exercise.secondaryMuscles).toEqual([])
  })

  it('passes an unknown name through', () => {
    expect(lookupResponse(empty, library)).toEqual({ kind: 'unknown' })
  })
})
