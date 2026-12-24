'use client'

import { type LocalDate, suggestsPlateau, type TrainedMuscle } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { db, repositories } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { exerciseName } from '@/features/exercises/library'
import { CloseIcon } from '@/ui/close-icon'
import { Pressable, PressableLink } from '@/ui/pressable'

import { type Lift, lifts } from './lifts'
import { useAdviceTitle } from './plateau-card'
import { useStrengthData } from './use-strength'

const loadDismissals = () => db.dismissals.where('card').equals('plateau').toArray()

/**
 * The stalled-lift card on Today (M4-20, "Plateau verdict" in
 * docs/design/progress.md): the most trained lift the plateau rule flags and
 * that `suggestsPlateau` lets through, with its one suggestion and a button to
 * the exercise's page. Putting it away hides that lift until its next plateau.
 * With no such lift it renders `otherwise`, the next suggestion in line.
 */
export function StalledLiftCard({
  today,
  lowMuscle,
  otherwise,
}: {
  today: LocalDate
  // The group the low-volume card names, put away or not; null when none.
  lowMuscle: TrainedMuscle | null
  otherwise: ReactNode
}) {
  const data = useStrengthData()
  const dismissals = useLiveQuery(loadDismissals)
  if (data === undefined || dismissals === undefined) return null
  // The log still names an exercise the user has deleted; there is nothing to do about it.
  const deleted = new Set(data.custom.filter((row) => row.deletedAt !== null).map(({ id }) => id))
  for (const { entry, stalled } of lifts(data, today)) {
    if (
      stalled !== null &&
      !deleted.has(entry.id) &&
      suggestsPlateau({ exercise: entry, plateau: stalled.plateau, lowMuscle, dismissals })
    ) {
      return <Suggestion entry={entry} stalled={stalled} today={today} />
    }
  }
  return otherwise
}

function Suggestion({
  entry,
  stalled,
  today,
}: {
  entry: Lift['entry']
  stalled: NonNullable<Lift['stalled']>
  today: LocalDate
}) {
  const t = useTranslations('today.stalledLift')
  const locale = useLocale()
  const advice = useAdviceTitle(stalled)

  return (
    <section
      aria-labelledby="stalled-lift-heading"
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <div className="-mt-8 -mr-8 flex items-center justify-between gap-12">
        <h2 id="stalled-lift-heading" className="text-label text-ink-2">
          {t('heading')}
        </h2>
        <Pressable
          aria-label={t('dismiss')}
          onClick={() => {
            void repositories.dismissals.create({
              card: 'plateau',
              exerciseId: entry.id,
              localDate: today,
            })
          }}
          className="shrink-0 rounded-full p-12 text-ink-3"
        >
          <CloseIcon />
        </Pressable>
      </div>
      <p className="text-section">
        {t('title', { exercise: exerciseName(entry, locale), weeks: stalled.weeks })}
      </p>
      <p className="text-body text-ink-2">{t('advice', { advice })}</p>
      <PressableLink
        href={`/progress/exercise#${entry.id}`}
        className="rounded-full bg-sunk px-16 py-12 text-center text-body font-semibold text-ink"
      >
        {t('open')}
      </PressableLink>
    </section>
  )
}
