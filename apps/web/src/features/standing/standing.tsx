'use client'

import {
  type LocalDate,
  type StandingGroup,
  standingLift,
  type StandingNeed,
  type StrengthStanding,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { TARGETS_HREF } from '@/features/food/targets-link'
import { formatShortDay } from '@/features/history/dates'
import { formatWeight } from '@/features/workout/exercise-info'
import { PressableLink } from '@/ui/pressable'

import { type StandingState, useStanding } from './use-standing'

type Placed = Extract<StrengthStanding, { kind: 'standing' }>

/**
 * Where a lift sits among powerlifters ("Strength standing" in
 * docs/design-system.md): the percentile with its scale, who it is compared
 * with, the set it rests on and the caveat, or what is still missing. Nothing
 * for an exercise without norms or not done lately.
 */
export function StrengthStandingSection({
  exerciseId,
  className,
}: {
  exerciseId: string
  className: string
}) {
  return standingLift(exerciseId) === null ? null : (
    <LoadedSection exerciseId={exerciseId} className={className} />
  )
}

function LoadedSection({ exerciseId, className }: { exerciseId: string; className: string }) {
  const t = useTranslations('standing')
  const state = useStanding(exerciseId)
  if (state === undefined || state.standing === null) return null
  const { standing, unit } = state
  return (
    <section className={`flex flex-col gap-12 ${className}`}>
      <div className="flex justify-between gap-12 text-label text-ink-2">
        <h2>{t('heading')}</h2>
        {/* The data's own name, the same in every language. */}
        <span className="text-ink-3">OpenPowerlifting</span>
      </div>
      <StandingBody standing={standing} unit={unit} />
    </section>
  )
}

function StandingBody({
  standing,
  unit,
}: {
  standing: StrengthStanding
  unit: StandingState['unit']
}) {
  const t = useTranslations('standing')
  switch (standing.kind) {
    case 'needs':
      return <StandingNeeds needs={standing.needs} />
    case 'outsideAges':
      return <p className="text-body">{t('outsideAges')}</p>
    case 'standing':
      return <StandingFigures standing={standing} unit={unit} />
  }
}

/**
 * What is still missing, with the way to enter it. Sex and birth year are
 * answers of the target calculator, which also takes a first weigh-in; a
 * weight alone is a weigh-in, on the weight page unless `weighIn` replaces
 * that link.
 */
export function StandingNeeds({ needs, weighIn }: { needs: StandingNeed[]; weighIn?: ReactNode }) {
  const t = useTranslations('standing')
  const weightOnly = needs[0] === 'bodyWeight'
  return (
    <>
      <p className="text-body">
        {t('needs', { missing: needs.map((need) => t(`need.${need}`)).join(t('separator')) })}
      </p>
      <p className="text-label text-ink-2">{t(weightOnly ? 'weighInHint' : 'profileHint')}</p>
      {weightOnly && weighIn !== undefined ? (
        weighIn
      ) : (
        <PressableLink
          href={weightOnly ? '/progress/weight' : TARGETS_HREF}
          className="self-start rounded-full bg-sunk px-16 py-12 text-body font-semibold text-ink"
        >
          {t(weightOnly ? 'weighIn' : 'profile')}
        </PressableLink>
      )}
    </>
  )
}

function StandingFigures({ standing, unit }: { standing: Placed; unit: StandingState['unit'] }) {
  const t = useTranslations('standing')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const band = useBandText()
  const { best, beyond, group, next } = standing
  const number = new Intl.NumberFormat(locale)
  const unitText = tWorkout(`unit.${unit}`)
  const weight = (kg: number) => `${formatWeight(kg, unit)} ${unitText}`
  return (
    <>
      <div className="flex flex-col gap-8">
        <p className="flex flex-wrap items-baseline gap-x-8">
          {beyond !== null && <span className="text-body font-semibold">{t(beyond)}</span>}
          <span className="num text-title">{percentText(standing.percentile)}</span>
          <span className="text-label text-ink-2">{t('ofGroup')}</span>
        </p>
        <Scale percentile={standing.percentile} />
        <div aria-hidden className="num flex justify-between text-label text-ink-3">
          <span>0</span>
          <span>50</span>
          <span>100</span>
        </div>
      </div>
      {next !== null && (
        <p className="text-body font-semibold">
          {t('next', { e1rm: weight(next.e1rmKg), share: percentText(next.percentile) })}
        </p>
      )}
      <p className="text-body">
        {t(`group.${group.sex}`, {
          band: band(group),
          from: group.ageFrom,
          to: group.ageTo,
          lifters: number.format(group.lifters),
        })}
      </p>
      <p className="text-label text-ink-2">
        {t('basis', {
          date: formatShortDay(best.localDate, locale),
          set: `${weight(best.set.weightKg)} × ${best.set.reps.toString()}`,
          e1rm: weight(best.value),
          bodyWeight: number.format(standing.bodyWeightKg),
        })}
      </p>
      {!standing.fewReps && <p className="text-label text-ink-2">{t('manyReps')}</p>}
      <p className="text-label font-normal text-ink-2">{t('note')}</p>
    </>
  )
}

/** One line for the workout summary; only when there is a standing to show. */
export function StandingLine({ exerciseId, date }: { exerciseId: string; date: LocalDate }) {
  return standingLift(exerciseId) === null ? null : (
    <LoadedLine exerciseId={exerciseId} date={date} />
  )
}

function LoadedLine({ exerciseId, date }: { exerciseId: string; date: LocalDate }) {
  const t = useTranslations('standing')
  const band = useBandText()
  const tWorkout = useTranslations('workout')
  const state = useStanding(exerciseId, date)
  if (state?.standing?.kind !== 'standing') return null
  const { standing, unit } = state
  // Below the table the line names the first percentile and what reaches it.
  const target = formatWeight(standing.next?.e1rmKg ?? standing.best.value, unit)
  return (
    <div className="flex flex-col gap-8">
      <Scale percentile={standing.percentile} />
      <p className="text-label text-ink-2">
        {t(`line.${standing.beyond ?? 'within'}`, {
          share: percentText(standing.percentile),
          band: band(standing.group),
          e1rm: `${target} ${tWorkout(`unit.${unit}`)}`,
        })}
      </p>
    </div>
  )
}

export const percentText = (percentile: number) => `${Math.round(percentile).toString()}%`

function useBandText() {
  const t = useTranslations('standing')
  return ({ overKg, toKg }: StandingGroup) => {
    if (overKg === null) return toKg === null ? t('anyWeight') : t('upTo', { kg: toKg })
    return toKg === null ? t('over', { kg: overKg }) : t('between', { from: overKg, to: toKg })
  }
}

// The group from its weakest (left) to its strongest, with the user's place.
// The text beside it says the same.
export function Scale({ percentile }: { percentile: number }) {
  return (
    <div aria-hidden className="flex h-12 items-center">
      <div className="relative h-4 w-full rounded-full bg-line">
        <span
          className="absolute top-1/2 size-12 -translate-1/2 rounded-full bg-ink"
          style={{ left: `${percentile.toString()}%` }}
        />
      </div>
    </div>
  )
}
