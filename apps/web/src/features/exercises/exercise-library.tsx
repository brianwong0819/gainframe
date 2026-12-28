'use client'

import {
  BUILT_IN_EXERCISES,
  type Exercise,
  exerciseLogType,
  type MuscleGroup,
  muscleGroupSchema,
  type WeightUnit,
  type WorkoutSet,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { z } from 'zod'

import { weightUnits } from '@/db/client'
import type { ExerciseUsage } from '@/db/custom-exercises'
import { useLiveQuery } from '@/db/use-live-query'
import { PageHeader } from '@/ui/page-header'
import { Button } from '@/ui/button'
import { keepView, useKeptView } from '@/ui/place'
import { Pressable } from '@/ui/pressable'
import { SearchField } from '@/ui/search-field'
import { SettleGate } from '@/ui/settle-gate'
import { Sheet } from '@/ui/sheet'
import { useEarlyText } from '@/ui/use-early-text'
import { useIdFromHash } from '@/ui/use-id-from-hash'

import { AddToPlan } from '../plans/add-to-plan'
import { setTextFor } from '../workout/set-text'
import { ExerciseDetail } from './exercise-detail'
import { ExerciseForm } from './exercise-form'
import { type LookupConfidence, NoExerciseFound } from './exercise-lookup'
import {
  type ExerciseDraft,
  exerciseDraft,
  exerciseName,
  formatRest,
  type LibraryEntry,
  libraryEntries,
  newDraft,
} from './library'
import { CustomExerciseActions, MergeExercise } from './merge-exercise'
import { MuscleChips } from './muscle-chips'
import { useBestSets } from './use-best-sets'
import { useCustomExercises } from './use-custom-exercises'

const loadWeightUnits = () => weightUnits.all()

// What the list shows, found again on the way back from an exercise's page.
const viewSchema = z.object({
  query: z.string(),
  muscle: muscleGroupSchema.nullable(),
  doneOnly: z.boolean(),
})

interface Editing {
  exercise: Exercise | null
  initial: ExerciseDraft
  // The exercise lookup's confidence when it filled a new exercise.
  lookup: LookupConfidence | null
}

// What the sheet shows: the detail of an exercise, the form for a new or custom
// one, or the merge of a custom one into another.
type SheetContent =
  | ({ kind: 'form' } & Editing)
  | { kind: 'detail'; exercise: LibraryEntry }
  | { kind: 'merge'; exercise: Exercise; usage: ExerciseUsage }

// An exercise with its muscle, equipment and default rest and, once the user
// has done it, their best set at the right.
function EntryRow({
  entry,
  best,
  unit,
  onOpen,
}: {
  entry: LibraryEntry
  best: WorkoutSet | undefined
  unit: WeightUnit
  onOpen: (entry: LibraryEntry) => void
}) {
  const t = useTranslations('exercises')
  const tWorkout = useTranslations('workout')
  const tMuscle = useTranslations('muscle')
  const tEquipment = useTranslations('equipment')
  const tLogType = useTranslations('logType')
  const locale = useLocale()
  const logType = exerciseLogType(entry)
  return (
    <li className="border-t border-line first:border-t-0">
      <Pressable
        className="flex w-full items-center justify-between gap-12 py-12 text-left"
        onClick={() => {
          onOpen(entry)
        }}
      >
        <span className="flex min-w-0 flex-col">
          <span className="text-body text-ink">{exerciseName(entry, locale)}</span>
          <span className="text-label text-ink-3">
            {tMuscle(entry.muscle)} · {tEquipment(entry.equipment)}
            {' · '}
            {logType === 'cardio'
              ? tLogType('cardio')
              : t('restLabel', { rest: formatRest(entry.defaultRestS) })}
            {logType === 'duration' && ` · ${tLogType('duration')}`}
            {entry.custom && ` · ${t('custom')}`}
          </span>
        </span>
        {best && (
          <span className="shrink-0 text-label text-ink-3">
            {t('best')}{' '}
            <span className="num text-ink">{setTextFor(entry, unit, tWorkout).full(best)}</span>
          </span>
        )}
      </Pressable>
    </li>
  )
}

export function ExerciseLibrary() {
  const t = useTranslations('exercises')
  const tForm = useTranslations('exerciseForm')
  const tCustom = useTranslations('customExercise')
  const tVolume = useTranslations('progress.volume')
  const custom = useCustomExercises()
  const kept = useKeptView('/workout/exercises', viewSchema)
  const [query, setQuery] = useState(kept?.query ?? '')
  const earlyQuery = useEarlyText(setQuery)
  // `/workout/exercises#<muscle>` opens filtered to that group, from the volume
  // page's selected muscle; back then returns there.
  const fromHash = muscleGroupSchema.safeParse(useIdFromHash())
  const [picked, setMuscle] = useState<MuscleGroup | null | undefined>(kept?.muscle)
  const muscle = picked === undefined ? (fromHash.success ? fromHash.data : null) : picked
  const [doneOnly, setDoneOnly] = useState(kept?.doneOnly ?? false)
  const best = useBestSets()
  const units = useLiveQuery(loadWeightUnits)
  const locale = useLocale()
  const [content, setContent] = useState<SheetContent | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  const shownCustom =
    content?.kind === 'detail' && content.exercise.custom ? content.exercise : null

  // The "done" filter is offered once an exercise has been done.
  const hasDone = best !== undefined && best.size > 0
  const entries = libraryEntries(custom ?? [], muscle, query).filter(
    ({ id }) => !(doneOnly && hasDone) || best.has(id),
  )
  const total = BUILT_IN_EXERCISES.length + (custom?.length ?? 0)

  function open(next: SheetContent) {
    // The sheet is the way on to an exercise's page.
    keepView({ query, muscle, doneOnly })
    setContent(next)
    setSheetOpen(true)
  }

  function edit(exercise: Exercise) {
    open({
      kind: 'form',
      exercise,
      initial: exerciseDraft(exercise),
      lookup: null,
    })
  }

  return (
    <main className="flex flex-col gap-20">
      <PageHeader
        back={
          fromHash.success
            ? { href: '/progress/volume', label: tVolume('title') }
            : { href: '/workout', label: t('back') }
        }
        title={t('title')}
        line={t('count', { count: total })}
        action={
          <Button
            kind="second"
            size="small"
            onClick={() => {
              open({ kind: 'form', exercise: null, initial: newDraft('', muscle), lookup: null })
            }}
          >
            {t('new')}
          </Button>
        }
      />

      <SearchField
        ref={earlyQuery}
        value={query}
        onChange={setQuery}
        label={t('searchLabel')}
        placeholder={t('search')}
        ground="bg-surface"
      />

      {/* The "done" chip leads the row, so the row waits until it is known. */}
      <SettleGate ready={best !== undefined}>
        <MuscleChips
          muscle={muscle}
          onMuscle={setMuscle}
          done={
            hasDone
              ? {
                  on: doneOnly,
                  onToggle: () => {
                    setDoneOnly(!doneOnly)
                  },
                }
              : undefined
          }
        />
      </SettleGate>

      {custom !== undefined &&
        (entries.length > 0 ? (
          <ul className="rounded-group bg-surface px-16" aria-label={t('listLabel')}>
            {entries.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                best={best?.get(entry.id)}
                unit={units?.get(entry.id) ?? 'kg'}
                onOpen={(entry) => {
                  open({ kind: 'detail', exercise: entry })
                }}
              />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-start gap-12 rounded-group bg-surface p-16">
            <p className="text-body text-ink-2">
              {query.trim() === '' ? t('emptyDone') : t('empty', { query: query.trim() })}
            </p>
            {query.trim() !== '' && (
              <NoExerciseFound
                key={query.trim()}
                query={query.trim()}
                muscle={muscle}
                onCreate={(initial, lookup) => {
                  open({ kind: 'form', exercise: null, initial, lookup })
                }}
                onUse={(entry) => {
                  open({ kind: 'detail', exercise: entry })
                }}
              />
            )}
          </div>
        ))}

      <Sheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false)
        }}
        closeLabel={t('close')}
        title={
          content?.kind === 'detail'
            ? exerciseName(content.exercise, locale)
            : content?.kind === 'merge'
              ? tCustom('mergeTitle')
              : content?.exercise
                ? tForm('editTitle')
                : tForm('newTitle')
        }
        // Its rows then give way to a text and a button above where they were, so
        // a double tap on a row does not reach the button.
        fullHeight={content?.kind === 'merge'}
      >
        {content?.kind === 'detail' && (
          <ExerciseDetail exercise={content.exercise}>
            <AddToPlan key={content.exercise.id} exerciseId={content.exercise.id} />
            {shownCustom && (
              <CustomExerciseActions
                key={shownCustom.id}
                exercise={shownCustom}
                onEdit={() => {
                  edit(shownCustom)
                }}
                onMerge={(usage) => {
                  open({ kind: 'merge', exercise: shownCustom, usage })
                }}
                onDeleted={() => {
                  setSheetOpen(false)
                }}
              />
            )}
          </ExerciseDetail>
        )}
        {content?.kind === 'merge' && (
          <MergeExercise
            key={content.exercise.id}
            exercise={content.exercise}
            usage={content.usage}
            onBack={() => {
              open({ kind: 'detail', exercise: { ...content.exercise, custom: true } })
            }}
            onMerged={(into) => {
              open({ kind: 'detail', exercise: into })
            }}
          />
        )}
        {content?.kind === 'form' && (
          <ExerciseForm
            key={content.exercise?.id ?? 'new'}
            editing={content.exercise}
            initial={content.initial}
            lookup={content.lookup}
            onDone={() => {
              setSheetOpen(false)
            }}
          />
        )}
      </Sheet>
    </main>
  )
}
