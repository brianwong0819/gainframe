import { describe, expect, it } from 'vitest'

import type { Exercise } from '@gainframe/shared'
import { BUILT_IN_EXERCISES, muscleGroupSchema } from '@gainframe/shared'

import {
  customCues,
  draftToExercise,
  exerciseDraft,
  exerciseName,
  findLibraryEntry,
  formatRest,
  libraryEntries,
  type MuscleSelection,
  newDraft,
  pickMuscle,
  replacementsFor,
  yoursFirst,
} from './library'

function custom(fields: Partial<Exercise> & Pick<Exercise, 'id' | 'createdAt'>): Exercise {
  return {
    userId: null,
    updatedAt: fields.createdAt,
    deletedAt: null,
    nameZh: null,
    nameEn: 'Landmine press',
    muscle: 'shoulders',
    secondaryMuscles: [],
    equipment: 'barbell',
    defaultRestS: 90,
    cues: null,
    logType: 'weight_reps',
    ...fields,
  }
}

const older = custom({
  id: '019a6000-0000-7000-8000-000000000001',
  createdAt: '2026-11-01T10:00:00.000Z',
})
const newer = custom({
  id: '019a6000-0000-7000-8000-000000000002',
  createdAt: '2026-11-02T10:00:00.000Z',
  nameEn: 'Landmine row',
  muscle: 'back',
})

describe('libraryEntries', () => {
  it('lists custom exercises newest first, before the built-in ones', () => {
    const entries = libraryEntries([older, newer], null, '')
    expect(entries.slice(0, 3).map((entry) => entry.nameEn)).toEqual([
      'Landmine row',
      'Landmine press',
      'Barbell bench press',
    ])
    expect(entries[0]?.custom).toBe(true)
    expect(entries[2]?.custom).toBe(false)
  })

  it('narrows to one muscle group and the query', () => {
    expect(libraryEntries([older, newer], 'back', 'landmine').map((e) => e.nameEn)).toEqual([
      'Landmine row',
    ])
    expect(libraryEntries([], 'chest', '').every((entry) => entry.muscle === 'chest')).toBe(true)
  })

  it('groups the built-in exercises by muscle in the filter order', () => {
    const order = muscleGroupSchema.options
    const muscles = libraryEntries([], null, '').map((entry) => order.indexOf(entry.muscle))
    expect(muscles).toEqual([...muscles].sort((a, b) => a - b))
    expect(muscles).toHaveLength(BUILT_IN_EXERCISES.length)
  })
})

describe('yoursFirst', () => {
  const entries = ['bench', 'fly', 'row', 'squat'].map((id) => ({ id }))
  const ids = (list: { id: string }[]) => list.map(({ id }) => id)
  const last = new Map([
    ['squat', '2026-12-20T10:00:00.000Z'],
    ['bench', '2026-12-18T10:00:00.000Z'],
    ['row', '2026-12-22T10:00:00.000Z'],
  ])

  it('lists the trained exercises by their last day, then the rest in library order', () => {
    const { yours, rest } = yoursFirst(entries, last, new Set())
    expect(ids(yours)).toEqual(['row', 'squat', 'bench'])
    expect(ids(rest)).toEqual(['fly'])
  })

  it('leaves an exercise already in the workout in its place in the library', () => {
    const { yours, rest } = yoursFirst(entries, last, new Set(['row']))
    expect(ids(yours)).toEqual(['squat', 'bench'])
    expect(ids(rest)).toEqual(['fly', 'row'])
  })

  it('keeps the library as it is before anything was trained', () => {
    const { yours, rest } = yoursFirst(entries, new Map(), new Set(['bench']))
    expect(yours).toEqual([])
    expect(rest).toEqual(entries)
  })
})

describe('replacementsFor', () => {
  const press = { ...older, custom: true } as const
  const entries = libraryEntries([older, newer], null, '')

  it('puts the same muscle first, trained exercises leading, without the exercise itself', () => {
    const trained = entries.filter(({ muscle }) => muscle === 'shoulders').at(-1)
    if (trained === undefined) expect.fail('No shoulder exercise')
    const last = new Map([
      [trained.id, '2026-11-05T10:00:00.000Z'],
      [newer.id, '2026-11-04T10:00:00.000Z'],
    ])
    const { near, rest } = replacementsFor(entries, last, { ...press, nameEn: 'Own lift' })
    expect(near[0]?.id).toBe(trained.id)
    expect(new Set(near.map(({ muscle }) => muscle))).toEqual(new Set(['shoulders']))
    expect(near.some(({ id }) => id === older.id)).toBe(false)
    expect(rest[0]?.id).toBe(newer.id)
  })

  it('leads with a similar name, which a second copy usually has', () => {
    const own = custom({
      id: '019a6000-0000-7000-8000-000000000003',
      createdAt: '2026-11-03T10:00:00.000Z',
      nameEn: 'Bench press',
      muscle: 'chest',
    })
    const other = entries.find(
      ({ muscle, nameEn }) => muscle === 'chest' && !/bench press/i.test(nameEn ?? ''),
    )
    if (other === undefined) expect.fail('No other chest exercise')
    const last = new Map([[other.id, '2026-11-05T10:00:00.000Z']])
    const { near } = replacementsFor(entries, last, { ...own, custom: true })
    expect(near[0]?.nameEn).toMatch(/bench press/i)
  })

  it('leaves out exercises whose sets would mean something else', () => {
    const { near, rest } = replacementsFor(entries, new Map(), press)
    const offered = [...near, ...rest]
    expect(offered.some(({ equipment }) => equipment === 'bodyweight')).toBe(false)
    expect(offered.every(({ logType }) => (logType ?? 'weight_reps') === 'weight_reps')).toBe(true)
  })
})

describe('exerciseName', () => {
  it('uses the app language and falls back to the other name', () => {
    const bench = { nameZh: '卧推', nameEn: 'Bench press' }
    expect(exerciseName(bench, 'zh')).toBe('卧推')
    expect(exerciseName(bench, 'en')).toBe('Bench press')
    expect(exerciseName({ nameZh: null, nameEn: 'Landmine press' }, 'zh')).toBe('Landmine press')
  })
})

describe('formatRest', () => {
  it('formats seconds as m:ss', () => {
    expect(formatRest(0)).toBe('0:00')
    expect(formatRest(90)).toBe('1:30')
    expect(formatRest(600)).toBe('10:00')
  })
})

describe('draftToExercise', () => {
  it('trims names and turns a blank name into null', () => {
    const values = draftToExercise({
      nameZh: '  ',
      nameEn: ' Landmine press ',
      muscle: 'shoulders',
      secondaryMuscles: ['triceps'],
      equipment: 'barbell',
      defaultRestS: 90,
      cuesZh: '',
      cuesEn: '',
      logType: 'weight_reps',
    })
    expect(values.nameZh).toBeNull()
    expect(values.nameEn).toBe('Landmine press')
    expect(values.cues).toBeNull()
  })

  it('keeps up to three trimmed, non-blank cue lines per language', () => {
    const values = draftToExercise({
      ...newDraft('Landmine press', 'shoulders'),
      muscle: 'shoulders',
      cuesZh: ' 核心收紧 \n\n 推到手臂伸直\n肘不外翻\n第四条',
      cuesEn: `${'x'.repeat(90)}\n`,
    })
    expect(values.cues).toEqual({
      zh: ['核心收紧', '推到手臂伸直', '肘不外翻'],
      en: ['x'.repeat(80)],
    })
  })
})

describe('exerciseDraft', () => {
  it('turns stored cues into one line each and back unchanged', () => {
    const exercise = custom({
      id: '01960000-0000-7000-8000-000000000010',
      createdAt: '2026-12-01T00:00:00.000Z',
      cues: { zh: ['胸贴靠垫', '肘往后拉'], en: [] },
    })
    const draft = exerciseDraft(exercise)
    expect(draft.cuesZh).toBe('胸贴靠垫\n肘往后拉')
    expect(draft.cuesEn).toBe('')
    expect(draftToExercise({ ...draft, muscle: exercise.muscle }).cues).toEqual(exercise.cues)
  })

  it('keeps the log type through an edit', () => {
    const exercise = custom({
      id: '01960000-0000-7000-8000-000000000011',
      createdAt: '2026-12-01T00:00:00.000Z',
      logType: 'duration',
    })
    const draft = exerciseDraft(exercise)
    expect(draftToExercise({ ...draft, muscle: exercise.muscle }).logType).toBe('duration')
  })
})

describe('customCues', () => {
  it('reads the app language first and falls back to the other one', () => {
    const cues = { zh: ['胸贴靠垫'], en: ['Chest on the pad'] }
    expect(customCues(cues, 'en')).toEqual(['Chest on the pad'])
    expect(customCues({ ...cues, zh: [] }, 'zh')).toEqual(['Chest on the pad'])
    expect(customCues(null, 'zh')).toEqual([])
  })
})

describe('newDraft', () => {
  it('puts a Chinese search in the Chinese name and any other in the English one', () => {
    expect(newDraft(' 史密斯深蹲 ', null)).toMatchObject({ nameZh: '史密斯深蹲', nameEn: '' })
    expect(newDraft('Smith squat', 'quads')).toMatchObject({
      nameZh: '',
      nameEn: 'Smith squat',
      muscle: 'quads',
    })
  })
})

describe('pickMuscle', () => {
  const none: MuscleSelection = { muscle: null, secondaryMuscles: [] }
  const taps = (...muscles: Parameters<typeof pickMuscle>[1][]) => muscles.reduce(pickMuscle, none)

  it('makes the first tap primary and later taps secondary', () => {
    expect(taps('chest', 'triceps', 'shoulders')).toEqual({
      muscle: 'chest',
      secondaryMuscles: ['triceps', 'shoulders'],
    })
  })

  it('unpicks a secondary muscle', () => {
    expect(taps('chest', 'triceps', 'shoulders', 'triceps')).toEqual({
      muscle: 'chest',
      secondaryMuscles: ['shoulders'],
    })
  })

  it('promotes the first secondary muscle when the primary one is unpicked', () => {
    expect(taps('chest', 'triceps', 'shoulders', 'chest')).toEqual({
      muscle: 'triceps',
      secondaryMuscles: ['shoulders'],
    })
    expect(taps('chest', 'chest')).toEqual(none)
  })

  it('keeps full body on its own', () => {
    expect(taps('chest', 'triceps', 'full_body')).toEqual({
      muscle: 'full_body',
      secondaryMuscles: [],
    })
    expect(taps('full_body', 'quads')).toEqual({ muscle: 'quads', secondaryMuscles: [] })
  })
})

describe('findLibraryEntry', () => {
  it('finds a built-in exercise and a custom one, and nothing else', () => {
    expect(findLibraryEntry('00000000-0000-7000-8000-000000000001', [])).toMatchObject({
      custom: false,
      mechanic: 'compound',
    })
    const own = custom({
      id: '01960000-0000-7000-8000-000000000001',
      createdAt: '2026-11-13T00:00:00.000Z',
    })
    expect(findLibraryEntry(own.id, [own])).toEqual({ ...own, custom: true })
    expect(findLibraryEntry('01960000-0000-7000-8000-000000000002', [own])).toBeUndefined()
  })
})
