'use client'

import type { LocalDate, StrengthStanding, WeightUnit } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { WeighInButton } from '@/features/body/weigh-in-button'
import { exerciseName, findLibraryEntry } from '@/features/exercises/library'
import { formatWeight } from '@/features/workout/exercise-info'
import { PressableLink } from '@/ui/pressable'

import { percentText, Scale, StandingNeeds } from './standing'
import { useStandings } from './use-standing'

type Placed = Extract<StrengthStanding, { kind: 'standing' }>

/**
 * The strength standing card of the Progress page ("Strength standing" in
 * docs/design-system.md): each lift with norms done lately, with its place
 * among powerlifters, opening the exercise page and its full comparison. What
 * is missing is the same for every lift, so it is asked for once. Nothing when
 * no such lift was done lately or the age is outside the data.
 */
export function StandingCard({ today }: { today: LocalDate }) {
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
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <div className="flex justify-between gap-12 text-label text-ink-2">
        <h2>{t('heading')}</h2>
        {/* The data's own name, the same in every language. */}
        <span className="text-ink-3">OpenPowerlifting</span>
      </div>
      {needs === undefined ? (
        <>
          <ul>
            {placed.map((lift) => (
              <LiftRow key={lift.exerciseId} {...lift} />
            ))}
          </ul>
          <p className="text-label font-normal text-ink-2">{t('cardNote')}</p>
        </>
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
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const entry = findLibraryEntry(exerciseId, [])
  if (entry === undefined) return null
  const { beyond, next, percentile } = standing
  return (
    <li className="border-t border-line">
      <PressableLink
        href={`/progress/exercise#${exerciseId}`}
        className="flex flex-col gap-4 py-12"
      >
        <span className="flex items-baseline justify-between gap-12 text-body font-semibold">
          <span className="min-w-0 truncate">{exerciseName(entry, locale)}</span>
          <span className="num shrink-0">
            {t(`place.${beyond ?? 'within'}`, { share: percentText(percentile) })}
          </span>
        </span>
        <Scale percentile={percentile} />
        {/* A new lifter stays under the table for months, so the row says what enters it. */}
        {beyond === 'below' && next !== null && (
          <span className="text-label text-ink-2">
            {t('next', {
              e1rm: `${formatWeight(next.e1rmKg, unit)} ${tWorkout(`unit.${unit}`)}`,
              share: percentText(next.percentile),
            })}
          </span>
        )}
      </PressableLink>
    </li>
  )
}
