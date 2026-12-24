'use client'

import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { deviceTimeZone } from '@/i18n/time-zone'
import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'

import { useMilestoneText } from './milestone-text'
import { type JourneyView, useJourney } from './use-journey'

/**
 * The milestones a workout reached, as one line in its summary that opens
 * "Since day one" ("Since day one" in docs/design/journey.md): a tag, not a
 * celebration. Nothing when the workout reached none.
 */
export function WorkoutMilestones({ workoutId }: { workoutId: string }) {
  const [today] = useState<LocalDate>(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  const view = useJourney(today)
  if (view === undefined || view === null) return null
  return <MilestoneLine view={view} workoutId={workoutId} />
}

function MilestoneLine({ view, workoutId }: { view: JourneyView; workoutId: string }) {
  const t = useTranslations('summary')
  const text = useMilestoneText(view)
  const reached = view.milestones.reached.filter((each) => each.workoutId === workoutId)
  if (reached.length === 0) return null
  const goals = reached.map((each) => text.goal(each)).join(t('milestoneJoin'))
  return (
    <PressableLink
      href="/progress/journey"
      aria-label={t('milestoneLabel', { goals })}
      className="flex items-center gap-8 rounded-group bg-surface px-16 py-12"
    >
      <span className="shrink-0 rounded-full bg-accent-wash px-8 py-4 text-label font-semibold text-accent">
        {t('milestone')}
      </span>
      <span className="min-w-0 flex-1 text-body text-ink">{goals}</span>
      <Chevron direction="right" />
    </PressableLink>
  )
}
