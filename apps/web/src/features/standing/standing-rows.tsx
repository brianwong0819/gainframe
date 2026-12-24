'use client'

import type { LocalDate, StrengthStanding, WeightUnit } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { WeighInButton } from '@/features/body/weigh-in-button'
import { exerciseName, findLibraryEntry } from '@/features/exercises/library'
import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'

import { percentText, StandingNeeds, useNextPlace } from './standing'
import { useStandings } from './use-standing'

type Placed = Extract<StrengthStanding, { kind: 'standing' }>

/**
 * The foot of the Progress page's strength card ("Strength standing" in
 * docs/design/progress.md): each lift with norms done lately, with its place
 * among powerlifters, or under the table the estimated 1RM that enters it,
 * opening the exercise page and its full comparison. What is missing is the
 * same for every lift, so it is asked for once. Nothing when no such lift was
 * done lately or the age is outside the data.
 */
export function StandingRows({ today }: { today: LocalDate }) {
  const t = useTranslations('standing')
  const state = useStandings(today)
  if (state === undefined) return null
  const needs = state.lifts.flatMap(({ standing }) =>
    standing.kind === 'needs' ? [standing.needs] : [],
  )[0]
  const placed = state.lifts.flatMap(({ exerciseId, standing, unit }) =>
    standing.kind === 'standing' ? [{ exerciseId, standing, unit }] : [],
  )
  if (needs === undefined && placed.length === 0) return null

  return (
    <section
      aria-labelledby="standing-rows-heading"
      className="flex flex-col gap-8 border-t border-line py-12"
    >
      <h2 id="standing-rows-heading" className="text-label text-ink-2">
        {t('heading')}
      </h2>
      {needs === undefined ? (
        <ul>
          {placed.map((lift) => (
            <LiftRow key={lift.exerciseId} {...lift} />
          ))}
        </ul>
      ) : (
        <StandingNeeds
          needs={needs}
          weighIn={
            <WeighInButton
              rows={state.weighIns}
              today={today}
              className="self-start rounded-full bg-sunk px-16 py-12 text-body font-semibold text-ink"
            >
              {t('weighIn')}
            </WeighInButton>
          }
        />
      )}
    </section>
  )
}

function LiftRow({
  exerciseId,
  standing,
  unit,
}: {
  exerciseId: string
  standing: Placed
  unit: WeightUnit
}) {
  const t = useTranslations('standing')
  const locale = useLocale()
  const next = useNextPlace(standing, unit)
  const entry = findLibraryEntry(exerciseId, [])
  if (entry === undefined) return null
  return (
    <li>
      <PressableLink
        href={`/progress/exercise#${exerciseId}`}
        className="flex items-center justify-between gap-12 py-12 text-body"
      >
        <span className="flex min-w-0 flex-col gap-4">
          <span className="truncate">{exerciseName(entry, locale)}</span>
          {standing.beyond === 'below' && next !== null && (
            <span className="text-label text-ink-2">{next.reachShort}</span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-8">
          <span className="num font-semibold">
            {standing.beyond === 'below'
              ? next?.missing((weight) => weight)
              : t(`place.${standing.beyond ?? 'within'}`, {
                  share: percentText(standing.percentile),
                })}
          </span>
          <span className="text-ink-3">
            <Chevron direction="right" />
          </span>
        </span>
      </PressableLink>
    </li>
  )
}
