'use client'

import {
  nextPlace,
  type PlacedStanding,
  type StandingGroup,
  standingLift,
  type StandingNeed,
  type StrengthStanding,
  type WeightUnit,
  type Workout,
} from '@gainframe/shared'
import { motion, useReducedMotion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'

import { TARGETS_HREF } from '@/features/food/targets-link'
import { formatShortDay } from '@/features/history/dates'
import { formatWeight } from '@/features/workout/exercise-info'
import { ButtonLink } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { fade, reducedFade, std } from '@/ui/motion'
import { Pressable } from '@/ui/pressable'

import { type StandingState, useRaisedStanding, useStanding } from './use-standing'

/**
 * Where a lift sits among powerlifters ("Strength standing" in
 * docs/design/progress.md): the percentile with its scale, or under the table the
 * estimated 1RM that enters it, who it is compared with and, folded, how; or
 * what is still missing. Nothing for an exercise without norms or not done
 * lately.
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
        <ButtonLink
          kind="second"
          href={weightOnly ? '/progress/weight' : TARGETS_HREF}
          className="self-start"
        >
          {t(weightOnly ? 'weighIn' : 'profile')}
        </ButtonLink>
      )}
    </>
  )
}

function StandingFigures({
  standing,
  unit,
}: {
  standing: PlacedStanding
  unit: StandingState['unit']
}) {
  const t = useTranslations('standing')
  const locale = useLocale()
  const band = useBandText()
  const { beyond, group } = standing
  const next = useNextPlace(standing, unit)
  const number = new Intl.NumberFormat(locale)
  const reach = next !== null && <p className="text-body font-semibold">{next.reach}</p>
  return (
    <>
      <div className="flex flex-col gap-8">
        {beyond === 'below' ? (
          <>
            <p className="text-body font-semibold">
              {next?.missing(() => (
                <>
                  <span className="num text-title">{next.gap.value}</span>{' '}
                  <span className="text-label font-normal text-ink-2">{next.gap.unit}</span>
                </>
              ))}
            </p>
            {reach}
          </>
        ) : (
          <p className="flex flex-wrap items-baseline gap-x-8">
            {beyond !== null && <span className="text-body font-semibold">{t(beyond)}</span>}
            <span className="num text-title">{percentText(standing.percentile)}</span>
            <span className="text-label text-ink-2">{t('ofGroup')}</span>
          </p>
        )}
        <Scale percentile={standing.percentile} />
        <div aria-hidden className="num flex justify-between text-label text-ink-3">
          <span>0</span>
          <span>50</span>
          <span>100</span>
        </div>
      </div>
      {beyond !== 'below' && reach}
      <p className="text-body">
        {t(`group.${group.sex}`, {
          band: band(group),
          from: group.ageFrom,
          to: group.ageTo,
          lifters: number.format(group.lifters),
        })}
      </p>
      <HowCompared standing={standing} unit={unit} />
    </>
  )
}

// What the comparison rests on and how to read it, opened in place.
function HowCompared({ standing, unit }: { standing: PlacedStanding; unit: WeightUnit }) {
  const t = useTranslations('standing')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const reduce = useReducedMotion() === true
  const [open, setOpen] = useState(false)
  const { best } = standing
  const weight = (kg: number) => `${formatWeight(kg, unit)} ${tWorkout(`unit.${unit}`)}`
  return (
    <div className="-my-12 flex flex-col">
      <Pressable
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
        }}
        className="flex min-h-tap w-full items-center justify-between gap-12 py-12 text-left text-label font-semibold text-ink-2"
      >
        {t('how')}
        <motion.span
          aria-hidden
          className="text-ink-3"
          animate={{ rotate: open ? 90 : 0 }}
          transition={reduce ? reducedFade : std}
        >
          <Chevron direction="right" />
        </motion.span>
      </Pressable>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduce ? reducedFade : fade}
          className="flex flex-col gap-8 pb-12 text-label text-ink-2"
        >
          <p>
            {t('basis', {
              date: formatShortDay(best.localDate, locale),
              set: `${weight(best.set.weightKg)} × ${best.set.reps.toString()}`,
              e1rm: weight(best.value),
              bodyWeight: new Intl.NumberFormat(locale).format(standing.bodyWeightKg),
            })}
          </p>
          {!standing.fewReps && <p>{t('manyReps')}</p>}
          <p className="font-normal">{t('note')}</p>
        </motion.div>
      )}
    </div>
  )
}

/**
 * The next percentile up in words: the estimated 1RM that reaches it, and how
 * far away it is with the weight drawn by `draw`. Null past the top.
 */
export function useNextPlace({ next, best }: PlacedStanding, unit: WeightUnit) {
  const t = useTranslations('standing')
  const tWorkout = useTranslations('workout')
  const place = nextPlace(next, best.value, unit)
  if (place === null) return null
  const weight = (value: number) => `${value.toString()} ${tWorkout(`unit.${unit}`)}`
  const figures = { e1rm: weight(place.e1rm), share: percentText(place.percentile) }
  return {
    reach: t('next', figures),
    // The same on one line of a list row.
    reachShort: t('enter', figures),
    // The distance in two parts, for a place that draws the figure large.
    gap: { value: place.missing.toString(), unit: tWorkout(`unit.${unit}`) },
    missing: (draw: (weight: ReactNode) => ReactNode) =>
      t.rich('missing', { weight: draw, value: weight(place.missing) }),
  }
}

/** One line for the workout summary, when the workout raised the standing to a new step. */
export function StandingLine({ exerciseId, workout }: { exerciseId: string; workout: Workout }) {
  return standingLift(exerciseId) === null ? null : (
    <LoadedLine exerciseId={exerciseId} workout={workout} />
  )
}

function LoadedLine({ exerciseId, workout }: { exerciseId: string; workout: Workout }) {
  const t = useTranslations('standing')
  const band = useBandText()
  const standing = useRaisedStanding(exerciseId, workout)
  if (standing === undefined || standing === null) return null
  return (
    <div className="flex flex-col gap-8">
      <Scale percentile={standing.percentile} />
      <p className="text-label text-ink-2">
        {t(standing.beyond === 'above' ? 'line.above' : 'line.within', {
          share: percentText(standing.percentile),
          band: band(standing.group),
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
function Scale({ percentile }: { percentile: number }) {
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
