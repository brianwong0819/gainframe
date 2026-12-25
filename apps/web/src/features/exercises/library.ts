import type {
  BuiltInExercise,
  Exercise,
  ExerciseLookupAnswer,
  MuscleGroup,
} from '@gainframe/shared'
import { BUILT_IN_EXERCISES, muscleGroupSchema, searchByName, takesSetsOf } from '@gainframe/shared'

import type { NewRow } from '@/db/repositories'
import type { Locale } from '@/i18n/locale'

// One row of the library: a built-in exercise or one of the user's own.
export type LibraryEntry = (BuiltInExercise & { custom: false }) | (Exercise & { custom: true })

// Built-in IDs only grow at the end of the catalog, so the library groups the
// built-in exercises by primary muscle (in the filter's order) and keeps catalog
// order within a group; a later addition then sits beside its muscle group.
const muscleOrder = muscleGroupSchema.options
const builtIns: readonly LibraryEntry[] = BUILT_IN_EXERCISES.map((exercise): LibraryEntry => ({
  ...exercise,
  custom: false,
})).sort((a, b) => muscleOrder.indexOf(a.muscle) - muscleOrder.indexOf(b.muscle))

const builtInsById = new Map(builtIns.map((entry) => [entry.id, entry]))

// One exercise as a library entry, built-in or the user's own (`custom` may
// include deleted ones); undefined for an ID that matches neither.
export function findLibraryEntry(
  id: string,
  custom: readonly Exercise[],
): LibraryEntry | undefined {
  const builtIn = builtInsById.get(id)
  if (builtIn) return builtIn
  const own = custom.find((exercise) => exercise.id === id)
  return own && { ...own, custom: true }
}

// The user's exercises, newest first, then the built-in ones by muscle group,
// narrowed to one muscle group (null for all) and the search query.
export function libraryEntries(
  custom: readonly Exercise[],
  muscle: MuscleGroup | null,
  query: string,
): LibraryEntry[] {
  const own = [...custom]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((exercise): LibraryEntry => ({ ...exercise, custom: true }))
  const all = [...own, ...builtIns].filter((entry) => muscle === null || entry.muscle === muscle)
  return searchByName(all, query)
}

/**
 * The library as an exercise is added (M1-26): the ones the user has trained,
 * most recent first and without those already `taken` by the workout or plan
 * day, then the rest in the library's order. A taken exercise stays among the
 * rest, since one exercise may be done twice in a workout (heavy and light).
 */
export function yoursFirst<T extends { id: string }>(
  entries: readonly T[],
  lastTrained: ReadonlyMap<string, string>,
  taken: ReadonlySet<string>,
): { yours: T[]; rest: T[] } {
  const isYours = ({ id }: T) => lastTrained.has(id) && !taken.has(id)
  const trainedAt = ({ id }: T) => lastTrained.get(id) ?? ''
  return {
    yours: entries.filter(isYours).toSorted((a, b) => trainedAt(b).localeCompare(trainedAt(a))),
    rest: entries.filter((entry) => !isYours(entry)),
  }
}

/**
 * The exercises that can take the sets logged under `from` (M1-35): those of its
 * muscle, where the right one nearly always is, and the rest. In both the ones
 * with a similar name lead, then those the user has trained, most recent first.
 */
export function replacementsFor(
  entries: readonly LibraryEntry[],
  lastTrained: ReadonlyMap<string, string>,
  from: LibraryEntry,
): { near: LibraryEntry[]; rest: LibraryEntry[] } {
  const trainedAt = ({ id }: LibraryEntry) => lastTrained.get(id) ?? ''
  const alike = new Set(
    [from.nameZh, from.nameEn].flatMap((name) =>
      name === null ? [] : searchByName(entries, name).map(({ id }) => id),
    ),
  )
  const fitting = entries
    .filter((entry) => takesSetsOf(entry, from))
    .toSorted(
      (a, b) =>
        Number(alike.has(b.id)) - Number(alike.has(a.id)) ||
        trainedAt(b).localeCompare(trainedAt(a)),
    )
  return {
    near: fitting.filter(({ muscle }) => muscle === from.muscle),
    rest: fitting.filter(({ muscle }) => muscle !== from.muscle),
  }
}

// The name in the app's language, else the other one (a custom exercise may
// have only one).
export function exerciseName(
  exercise: Pick<Exercise, 'nameZh' | 'nameEn'>,
  locale: Locale,
): string {
  const [first, second] =
    locale === 'zh' ? [exercise.nameZh, exercise.nameEn] : [exercise.nameEn, exercise.nameZh]
  return first ?? second ?? ''
}

// Rest as m:ss, e.g. 90 → "1:30".
export function formatRest(seconds: number): string {
  return `${Math.floor(seconds / 60).toString()}:${(seconds % 60).toString().padStart(2, '0')}`
}

export const REST_STEP_S = 15
export const REST_MAX_S = 600

// A rest one step shorter or longer, within its limits.
export function stepRestS(restS: number, direction: -1 | 1): number {
  return Math.min(REST_MAX_S, Math.max(0, restS + direction * REST_STEP_S))
}

// The muscles picked in the form; a new exercise starts with no primary muscle.
export interface MuscleSelection {
  muscle: MuscleGroup | null
  secondaryMuscles: MuscleGroup[]
}

export interface ExerciseDraft extends MuscleSelection {
  nameZh: string
  nameEn: string
  equipment: Exercise['equipment']
  defaultRestS: number
  // Form cues as typed, one per line.
  cuesZh: string
  cuesEn: string
  // Kept as it is: the form does not offer a choice yet (M1-14).
  logType: Exercise['logType']
}

// One tap on a muscle in the form. The first muscle tapped becomes the primary
// one and later ones are secondary; tapping a picked muscle unpicks it, and the
// first secondary muscle takes over when the primary one is unpicked. Full body
// stands alone: picking it, or anything while it is picked, starts over.
export function pickMuscle(selection: MuscleSelection, tapped: MuscleGroup): MuscleSelection {
  const { muscle, secondaryMuscles } = selection
  if (tapped === muscle) {
    const [next = null, ...rest] = secondaryMuscles
    return { muscle: next, secondaryMuscles: rest }
  }
  if (secondaryMuscles.includes(tapped)) {
    return { muscle, secondaryMuscles: secondaryMuscles.filter((m) => m !== tapped) }
  }
  if (muscle === null) return { muscle: tapped, secondaryMuscles }
  if (muscle === 'full_body' || tapped === 'full_body') {
    return { muscle: tapped, secondaryMuscles: [] }
  }
  return { muscle, secondaryMuscles: [...secondaryMuscles, tapped] }
}

// Form values to repository input: names are trimmed, and a blank name is null.
const han = /\p{Script=Han}/u

// The form's starting values for a new exercise named after a search: a name
// with Chinese characters fills the Chinese name, anything else the English
// one.
export function newDraft(name: string, muscle: MuscleGroup | null): ExerciseDraft {
  const trimmed = name.trim()
  return {
    nameZh: han.test(trimmed) ? trimmed : '',
    nameEn: han.test(trimmed) ? '' : trimmed,
    muscle,
    secondaryMuscles: [],
    equipment: 'barbell',
    defaultRestS: 90,
    cuesZh: '',
    cuesEn: '',
    logType: 'weight_reps',
  }
}

// The form's starting values for editing a custom exercise.
export function exerciseDraft(exercise: Exercise): ExerciseDraft {
  return {
    nameZh: exercise.nameZh ?? '',
    nameEn: exercise.nameEn ?? '',
    muscle: exercise.muscle,
    secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment,
    defaultRestS: exercise.defaultRestS,
    cuesZh: exercise.cues?.zh.join('\n') ?? '',
    cuesEn: exercise.cues?.en.join('\n') ?? '',
    logType: exercise.logType,
  }
}

// The new exercise form's starting values from the lookup, cues one per line.
export function lookupDraft(
  exercise: Extract<ExerciseLookupAnswer, { kind: 'new' }>['exercise'],
): ExerciseDraft {
  return {
    nameZh: exercise.nameZh ?? '',
    nameEn: exercise.nameEn ?? '',
    muscle: exercise.muscle,
    secondaryMuscles: exercise.secondaryMuscles,
    equipment: exercise.equipment,
    defaultRestS: exercise.defaultRestS,
    cuesZh: exercise.cues.zh.join('\n'),
    cuesEn: exercise.cues.en.join('\n'),
    logType: 'weight_reps',
  }
}

// Typed cue lines: blank lines dropped, each line trimmed and cut to the
// schema's length, at most CUES_MAX of them.
export const CUES_MAX = 3
export const CUE_LENGTH_MAX = 80
function cueLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim().slice(0, CUE_LENGTH_MAX).trim())
    .filter((line) => line !== '')
    .slice(0, CUES_MAX)
}

// The cues of a custom exercise in the app's language, else the other one.
export function customCues(cues: Exercise['cues'], locale: Locale): string[] {
  if (cues === null) return []
  const [first, second] = locale === 'zh' ? [cues.zh, cues.en] : [cues.en, cues.zh]
  return first.length > 0 ? first : second
}

export function draftToExercise(draft: ExerciseDraft & { muscle: MuscleGroup }): NewRow<Exercise> {
  const name = (value: string) => (value.trim() === '' ? null : value.trim())
  const cues = { zh: cueLines(draft.cuesZh), en: cueLines(draft.cuesEn) }
  return {
    nameZh: name(draft.nameZh),
    nameEn: name(draft.nameEn),
    muscle: draft.muscle,
    secondaryMuscles: draft.secondaryMuscles,
    equipment: draft.equipment,
    defaultRestS: draft.defaultRestS,
    cues: cues.zh.length + cues.en.length > 0 ? cues : null,
    logType: draft.logType,
  }
}
