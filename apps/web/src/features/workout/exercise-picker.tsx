'use client'

import type { MuscleGroup } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useId, useState } from 'react'

import { Pressable } from '@/ui/pressable'
import { SearchField } from '@/ui/search-field'
import { SheetBack } from '@/ui/sheet-back'

import { ExerciseForm } from '../exercises/exercise-form'
import { type LookupConfidence, NoExerciseFound } from '../exercises/exercise-lookup'
import {
  type ExerciseDraft,
  exerciseName,
  type LibraryEntry,
  libraryEntries,
  yoursFirst,
} from '../exercises/library'
import { MuscleChips } from '../exercises/muscle-chips'
import { useCustomExercises } from '../exercises/use-custom-exercises'
import { useLastTrained } from '../exercises/use-last-trained'

// Exercises to pick from, a tap each. `side` stands at the right of a row, for
// what else can be done with it.
export function EntryList({
  entries,
  label,
  heading,
  onPick,
  side,
}: {
  entries: readonly LibraryEntry[]
  label: string
  // Shows the label above the list.
  heading: boolean
  onPick: (exercise: LibraryEntry) => void
  side?: ((exercise: LibraryEntry) => ReactNode) | undefined
}) {
  const tMuscle = useTranslations('muscle')
  const locale = useLocale()
  const headingId = useId()
  return (
    <section className="flex flex-col gap-4">
      {heading && (
        <h3 id={headingId} className="text-label text-ink-2">
          {label}
        </h3>
      )}
      <ul {...(heading ? { 'aria-labelledby': headingId } : { 'aria-label': label })}>
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="flex items-center gap-8 border-t border-line first:border-t-0"
          >
            <Pressable
              className="flex min-w-0 flex-1 flex-col py-12 text-left"
              onClick={() => {
                onPick(entry)
              }}
            >
              <span className="text-body text-ink">{exerciseName(entry, locale)}</span>
              <span className="text-label text-ink-3">{tMuscle(entry.muscle)}</span>
            </Pressable>
            {side?.(entry)}
          </li>
        ))}
      </ul>
    </section>
  )
}

// The exercise library as a list to pick from, with the library's search and
// muscle chips. Without a search the exercises the user has trained lead
// (`yoursFirst`); the list waits for that read, so no row moves under a tap. An
// exercise missing from the library is created here, with the library's form
// named after the search, and handed to `onCreated` once saved. The list stays
// mounted while the form shows, so its search survives "back".
export function ExercisePicker({
  taken,
  onPick,
  onCreated,
  side,
}: {
  // The ids of the exercises already in the workout or plan day.
  taken: ReadonlySet<string>
  onPick: (exercise: LibraryEntry) => void
  onCreated: (exercise: LibraryEntry) => void
  side?: ((exercise: LibraryEntry) => ReactNode) | undefined
}) {
  const t = useTranslations('exercises')
  const custom = useCustomExercises()
  const lastTrained = useLastTrained()
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null)
  const [creating, setCreating] = useState<{
    draft: ExerciseDraft
    lookup: LookupConfidence | null
  } | null>(null)
  const named = query.trim()
  const loaded = custom !== undefined && lastTrained !== undefined
  const entries = loaded ? libraryEntries(custom, muscle, query) : []
  const { yours, rest } =
    loaded && named === '' ? yoursFirst(entries, lastTrained, taken) : { yours: [], rest: entries }

  return (
    <>
      <div hidden={creating !== null} className="flex flex-col gap-12">
        <SearchField
          value={query}
          onChange={setQuery}
          label={t('searchLabel')}
          placeholder={t('search')}
          ground="bg-bg"
        />
        <MuscleChips muscle={muscle} onMuscle={setMuscle} />
        {yours.length > 0 && (
          <EntryList entries={yours} label={t('yours')} heading onPick={onPick} side={side} />
        )}
        {rest.length > 0 && (
          <EntryList
            entries={rest}
            label={yours.length > 0 ? t('others') : t('listLabel')}
            heading={yours.length > 0}
            onPick={onPick}
            side={side}
          />
        )}
        {loaded && entries.length === 0 && (
          <p className="text-body text-ink-2">{t('empty', { query: named })}</p>
        )}
        {loaded && named !== '' && (
          <NoExerciseFound
            key={named}
            query={named}
            muscle={muscle}
            onCreate={(draft, lookup) => {
              setCreating({ draft, lookup })
            }}
            onUse={onPick}
          />
        )}
      </div>
      {creating && (
        <div className="flex flex-col gap-16">
          <SheetBack
            label={t('backToList')}
            onBack={() => {
              setCreating(null)
            }}
          />
          <ExerciseForm
            editing={null}
            initial={creating.draft}
            lookup={creating.lookup}
            onDone={(exercise) => {
              setCreating(null)
              onCreated({ ...exercise, custom: true })
            }}
          />
        </div>
      )}
    </>
  )
}
