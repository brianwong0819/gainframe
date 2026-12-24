'use client'

import {
  displayWeight,
  domainConfig,
  type Journey,
  type LiftJourney,
  type WeekFigures,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { exerciseName } from '@/features/exercises/library'
import { useWidth } from '@/ui/plot'
import { PressableLink } from '@/ui/pressable'

import type { JourneyView } from './use-journey'

const DASH = '–'

/**
 * The first seven days against the last seven, food and
 * training side by side, so the user sees what changed with the weight.
 */
export function CompareTable({ journey }: { journey: Journey }) {
  const t = useTranslations('journey.compare')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const tenth = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })

  if (journey.compare === null) {
    return (
      <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
        <h2 className="text-label text-ink-2">{t('heading')}</h2>
        <p className="text-body text-ink-2">
          {t('wait', { count: domainConfig.journey.compareMinDays - journey.day })}
        </p>
      </section>
    )
  }

  const { first, last } = journey.compare
  const rows: {
    key: 'weight' | 'protein' | 'kcal' | 'sets' | 'session'
    value: (week: WeekFigures) => string
  }[] = [
    {
      key: 'weight',
      value: ({ weightKg }) => (weightKg === null ? DASH : `${tenth.format(weightKg)} kg`),
    },
    {
      key: 'protein',
      value: ({ proteinG }) => (proteinG === null ? DASH : `${whole.format(proteinG)} g`),
    },
    {
      key: 'kcal',
      value: ({ kcal }) => (kcal === null ? DASH : `${whole.format(kcal)} kcal`),
    },
    { key: 'sets', value: ({ workingSets }) => whole.format(workingSets) },
    {
      key: 'session',
      value: ({ sessionS }) =>
        sessionS === null ? DASH : t('minutes', { count: Math.round(sessionS / 60) }),
    },
  ]
  return (
    <section className="rounded-group bg-surface px-16 pt-8 pb-12">
      <table className="w-full">
        <caption className="pt-8 pb-8 text-left text-label text-ink-2">{t('heading')}</caption>
        <thead>
          <tr className="text-label text-ink-2">
            <td />
            <th scope="col" className="pb-8 text-right font-medium">
              {t('first')}
            </th>
            <th scope="col" className="pb-8 pl-16 text-right font-medium">
              {t('last')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, value }) => (
            <tr key={key} className="border-t border-line">
              <th scope="row" className="py-12 text-left text-body font-normal">
                {t(key)}
              </th>
              <td className="num py-12 text-right text-body whitespace-nowrap text-ink-2">
                {value(first)}
              </td>
              <td className="num py-12 pl-16 text-right text-body font-semibold whitespace-nowrap">
                {value(last)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-line pt-12 text-label text-ink-2">{t('note')}</p>
    </section>
  )
}

/** Each main lift's first and best value, with the change and its line. */
export function LiftList({ view }: { view: JourneyView }) {
  const t = useTranslations('journey.lifts')
  const { lifts } = view.journey
  return (
    <section className="flex flex-col rounded-group bg-surface px-16 pt-16">
      <h2 className="pb-8 text-label text-ink-2">{t('heading')}</h2>
      {lifts.length === 0 ? (
        <p className="pb-16 text-body text-ink-2">{t('empty')}</p>
      ) : (
        <ul className="pb-4">
          {lifts.map((lift) => (
            <LiftRow key={lift.exerciseId} lift={lift} view={view} />
          ))}
        </ul>
      )}
    </section>
  )
}

const SPARK_H = 28
const SPARK_PAD = 4

function LiftRow({ lift, view }: { lift: LiftJourney; view: JourneyView }) {
  const t = useTranslations('journey.lifts')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const [box, width] = useWidth()
  const entry = view.exercises.get(lift.exerciseId)
  if (entry === undefined) return null
  const unit = view.units.get(lift.exerciseId) ?? 'kg'
  const reps = lift.measure === 'reps'
  const value = (kgOrReps: number) => (reps ? kgOrReps : displayWeight(kgOrReps, unit))
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: reps ? 0 : 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', signDisplay: 'exceptZero' })
  const unitText = reps ? t('repsUnit') : tWorkout(`unit.${unit}`)
  const name = exerciseName(entry, locale)
  const from = `${number.format(value(lift.first.value))} ${unitText}`
  const best = `${number.format(value(lift.best.value))} ${unitText}`

  // The line of every workout's best set, scaled to the row's width.
  const values = lift.points.map(({ value: each }) => each)
  const low = Math.min(...values)
  const high = Math.max(Math.max(...values), low + 1)
  const last = lift.points.length - 1
  const line = lift.points
    .map(({ value: each }, index) => {
      const x = SPARK_PAD + (last === 0 ? 0 : (index / last) * (width - SPARK_PAD * 2))
      const y = SPARK_H - SPARK_PAD - ((each - low) / (high - low)) * (SPARK_H - SPARK_PAD * 2)
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')

  return (
    <li className="border-t border-line">
      <PressableLink
        href={`/progress/exercise#${entry.id}`}
        aria-label={t('rowLabel', { name, from, best, change: percent.format(lift.change) })}
        className="flex flex-col gap-8 py-12"
      >
        {/* A long name takes the first line and the figures the next. */}
        <span className="flex flex-wrap items-center justify-between gap-x-12 gap-y-4">
          <span className="flex min-w-0 items-center gap-8">
            <span className="line-clamp-2 text-body font-semibold">{name}</span>
            <span className="num shrink-0 rounded-full bg-accent-wash px-8 py-4 text-label text-accent">
              {percent.format(lift.change)}
            </span>
          </span>
          <span className="num shrink-0 text-body whitespace-nowrap">
            <span className="text-label text-ink-2">
              {number.format(value(lift.first.value))} →{' '}
            </span>
            <span className="font-semibold">{number.format(value(lift.best.value))}</span>{' '}
            <span className="text-label text-ink-2">{unitText}</span>
          </span>
        </span>
        <div ref={box} className="h-28">
          {width > 0 && (
            <svg width={width} height={SPARK_H} aria-hidden className="block">
              <path
                d={line}
                pathLength={1}
                className="chart-draw fill-none stroke-ink"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>
      </PressableLink>
    </li>
  )
}
