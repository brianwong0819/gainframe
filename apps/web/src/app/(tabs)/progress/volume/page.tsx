'use client'

import type { LocalDate } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { db } from '@/db/client'
import { completedSets } from '@/db/live-rows'
import { useLiveQuery } from '@/db/use-live-query'
import { MuscleSection } from '@/features/progress/muscle-section'
import { WeeklyVolume } from '@/features/progress/weekly-volume'
import { EmptyLog } from '@/features/workout/empty-log'
import { PageHeader } from '@/ui/page-header'

const readSets = () => completedSets(db)

// Training volume ("Progress charts" and "Muscle map" in
// docs/design/progress.md): the weekly bars, then the muscle section, which
// follows the week selected on the bars. An empty log shows neither.
export default function VolumePage() {
  const t = useTranslations('progress.volume')
  const tProgress = useTranslations('progress')
  const [selected, setSelected] = useState<{
    index: number
    from: LocalDate
    to: LocalDate
  } | null>(null)
  const sets = useLiveQuery(readSets)
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/progress', label: tProgress('title') }} title={t('title')} />
      {sets?.length === 0 && <EmptyLog message={t('none')} />}
      {sets !== undefined && sets.length > 0 && (
        <>
          <WeeklyVolume
            selected={selected?.index ?? null}
            onSelect={(index, week) => {
              setSelected(index === null || week === null ? null : { index, ...week })
            }}
          />
          <MuscleSection
            selected={selected}
            onReset={() => {
              setSelected(null)
            }}
          />
        </>
      )}
    </main>
  )
}
