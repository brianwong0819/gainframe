'use client'

import type { MuscleGroup } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { useAiAccess } from '@/features/food/ai-access'
import { type EstimateProblem, problemOf } from '@/features/food/estimate-error'
import { Pressable } from '@/ui/pressable'

import {
  type ExerciseDraft,
  exerciseName,
  findLibraryEntry,
  type LibraryEntry,
  lookupDraft,
  newDraft,
} from './library'
import { lookUpExercise } from './lookup'

export type LookupConfidence = 'high' | 'low'

type LookupState =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'builtIn'; entry: LibraryEntry }
  | { kind: 'unknown' }
  | { kind: 'problem'; problem: EstimateProblem }

const buttonClass =
  'rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink disabled:text-ink-3'

// What a search that found nothing offers: a new exercise named after the
// search and, for a member of the AI group, a lookup of the name (M1-16). The
// lookup either names the library exercise it stands for, to use instead of a
// duplicate, or opens the new exercise form prefilled for the user to check.
// Parents key it by the search, so a new search starts over.
export function NoExerciseFound({
  query,
  muscle,
  onCreate,
  onUse,
}: {
  query: string
  muscle: MuscleGroup | null
  onCreate: (draft: ExerciseDraft, confidence: LookupConfidence | null) => void
  onUse: (entry: LibraryEntry) => void
}) {
  const t = useTranslations('exerciseLookup')
  const tExercises = useTranslations('exercises')
  const tMuscle = useTranslations('muscle')
  const tEquipment = useTranslations('equipment')
  const locale = useLocale()
  const access = useAiAccess()
  const [state, setState] = useState<LookupState>({ kind: 'idle' })
  const createPlain = () => {
    onCreate(newDraft(query, muscle), null)
  }

  async function lookUp() {
    setState({ kind: 'busy' })
    try {
      const answer = await lookUpExercise(query)
      if (answer.kind === 'new') {
        setState({ kind: 'idle' })
        onCreate(lookupDraft(answer.exercise), answer.confidence)
        return
      }
      const entry = answer.kind === 'builtIn' ? findLibraryEntry(answer.exerciseId, []) : undefined
      setState(entry === undefined ? { kind: 'unknown' } : { kind: 'builtIn', entry })
    } catch (error) {
      setState({ kind: 'problem', problem: problemOf(error) })
    }
  }

  if (state.kind === 'builtIn') {
    const { entry } = state
    return (
      <div className="flex w-full flex-col gap-12" role="status">
        <p className="text-label text-ink-2">
          <span className="text-accent">{t('aiTag')}</span> {t('builtIn', { query })}
        </p>
        <div className="flex flex-col">
          <span className="text-body font-semibold text-ink">{exerciseName(entry, locale)}</span>
          <span className="text-label text-ink-3">
            {tMuscle(entry.muscle)} · {tEquipment(entry.equipment)}
          </span>
        </div>
        <div className="flex flex-wrap gap-8">
          <Pressable
            onClick={() => {
              onUse(entry)
            }}
            className="rounded-full bg-accent px-16 py-12 text-label font-semibold text-accent-ink"
          >
            {t('use')}
          </Pressable>
          <Pressable onClick={createPlain} className={buttonClass}>
            {t('createAnyway')}
          </Pressable>
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col items-start gap-12">
      <div className="flex flex-wrap gap-8">
        <Pressable onClick={createPlain} className={buttonClass}>
          {tExercises('createNamed', { query })}
        </Pressable>
        {access === 'allowed' && state.kind !== 'unknown' && (
          <Pressable
            disabled={state.kind === 'busy'}
            aria-busy={state.kind === 'busy'}
            onClick={() => {
              void lookUp()
            }}
            className={buttonClass}
          >
            {state.kind === 'busy' ? t('busy') : t('ask')}
          </Pressable>
        )}
      </div>
      {state.kind === 'unknown' && (
        <p role="status" className="text-label text-ink-2">
          {t('unknown')}
        </p>
      )}
      {state.kind === 'problem' && (
        <p role="status" className="text-label text-ink-2">
          {t(problemKey(state.problem))}
        </p>
      )}
    </div>
  )
}

// The few problems a lookup can meet; the rest read as a failed lookup.
function problemKey(problem: EstimateProblem): 'offline' | 'capped' | 'signIn' | 'failed' {
  if (problem === 'offline' || problem === 'capped' || problem === 'signIn') return problem
  return 'failed'
}
