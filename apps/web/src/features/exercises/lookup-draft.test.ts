import { describe, expect, it } from 'vitest'

import { draftToExercise, lookupDraft } from './library'

describe('lookupDraft', () => {
  it('fills the new exercise form from a lookup, one cue per line', () => {
    const exercise: Parameters<typeof lookupDraft>[0] = {
      nameZh: '胸托器械划船',
      nameEn: 'Chest-supported machine row',
      muscle: 'back',
      secondaryMuscles: ['biceps'],
      equipment: 'machine',
      defaultRestS: 90,
      cues: { zh: ['胸口贴紧靠垫', '手肘往后拉'], en: ['Keep your chest on the pad'] },
    }
    const draft = lookupDraft(exercise)
    expect(draft).toEqual({
      nameZh: '胸托器械划船',
      nameEn: 'Chest-supported machine row',
      muscle: 'back',
      secondaryMuscles: ['biceps'],
      equipment: 'machine',
      defaultRestS: 90,
      cuesZh: '胸口贴紧靠垫\n手肘往后拉',
      cuesEn: 'Keep your chest on the pad',
      logType: 'weight_reps',
    })
    expect(draftToExercise({ ...draft, muscle: 'back' }).cues).toEqual(exercise.cues)
  })

  it('leaves a name the lookup did not give blank', () => {
    const draft = lookupDraft({
      nameZh: null,
      nameEn: 'Seal row',
      muscle: 'back',
      secondaryMuscles: [],
      equipment: 'barbell',
      defaultRestS: 120,
      cues: { zh: [], en: [] },
    })
    expect(draft.nameZh).toBe('')
    expect(draft.cuesZh).toBe('')
  })
})
