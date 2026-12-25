'use client'

import type { MuscleGroup } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { SearchField } from '@/ui/search-field'

import { type LibraryEntry, libraryEntries, replacementsFor } from '../exercises/library'
import { MuscleChips } from '../exercises/muscle-chips'
import { useCustomExercises } from '../exercises/use-custom-exercises'
import { useLastTrained } from '../exercises/use-last-trained'
import { EntryList } from './exercise-picker'

// The library as the exercise that logged sets really belong to is picked
// (M1-35): only those that can take the sets, the ones for the same muscle first.
export function ReplacementPicker({
  from,
  hint,
  onPick,
}: {
  from: LibraryEntry
  // What happens to the sets, said above the list.
  hint: string
  onPick: (exercise: LibraryEntry) => void
}) {
  const t = useTranslations('exercises')
  const custom = useCustomExercises()
  const lastTrained = useLastTrained()
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null)
  const loaded = custom !== undefined && lastTrained !== undefined
  const { near, rest } = loaded
    ? replacementsFor(libraryEntries(custom, muscle, query), lastTrained, from)
    : { near: [], rest: [] }

  return (
    <div className="flex flex-col gap-12">
      <p className="text-label text-ink-2">{hint}</p>
      <SearchField
        value={query}
        onChange={setQuery}
        label={t('searchLabel')}
        placeholder={t('search')}
        ground="bg-bg"
      />
      <MuscleChips muscle={muscle} onMuscle={setMuscle} />
      {near.length > 0 && (
        <EntryList entries={near} label={t('sameMuscle')} heading onPick={onPick} />
      )}
      {rest.length > 0 && (
        <EntryList entries={rest} label={t('others')} heading={near.length > 0} onPick={onPick} />
      )}
      {loaded && near.length + rest.length === 0 && (
        <p className="text-body text-ink-2">{t('emptyReplacement')}</p>
      )}
    </div>
  )
}
