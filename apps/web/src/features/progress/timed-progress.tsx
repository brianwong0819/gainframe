'use client'

import {
  addDays,
  distanceUnitFor,
  formatClock,
  fromMeters,
  type LocalDate,
  type LogType,
  type TimedPoint,
  timedHistory,
} from '@gainframe/shared'
import { motion } from 'motion/react'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { exerciseName, type LibraryEntry } from '@/features/exercises/library'
import { formatDay, formatShortDay } from '@/features/history/dates'
import { setTextFor } from '@/features/workout/set-text'
import { useToday } from '@/i18n/use-today'
import { ButtonLink } from '@/ui/button'
import { fade } from '@/ui/motion'
import { NO_BREAK_SPACE } from '@/ui/no-break-space'
import { PageHeader } from '@/ui/page-header'
import { clockDomain, niceDomain } from '@/ui/plot'
import { RecordTag } from '@/ui/record-tag'
import { RollingNumber } from '@/ui/rolling-number'
import { SegmentedControl } from '@/ui/segmented-control'
import { Verdict } from '@/ui/verdict'

import { StrengthChart, StrengthLegend } from './strength-chart'
import { recentSpan, type StrengthData } from './use-strength'

type Measure = 'hold' | 'time' | 'distance'

const RECENT_LISTED = 5

const joined = (...parts: string[]) => parts.filter((part) => part !== '').join(' · ')

/**
 * The exercise page of a timed hold or a cardio exercise ("Progress charts" in
 * docs/design/progress.md): a hold by its longest time, with the added load
 * named; cardio by its time in each workout, or its distance once two workouts
 * have one. No estimated 1RM, plateau or standing, and no verdict on cardio,
 * where more is not always better.
 */
export function TimedProgress({
  data,
  entry,
  logType,
}: {
  data: StrengthData
  entry: LibraryEntry
  logType: Exclude<LogType, 'weight_reps'>
}) {
  const t = useTranslations('progress.strength')
  const tProgress = useTranslations('progress')
  const tMuscle = useTranslations('muscle')
  const tEquipment = useTranslations('equipment')
  const locale = useLocale()
  const today = useToday()
  const [picked, setPicked] = useState<'time' | 'distance'>('time')
  const [switched, setSwitched] = useState(false)
  const all = timedHistory({
    exerciseId: entry.id,
    logType,
    workouts: data.workouts,
    sets: data.sets,
  })
  const withDistance = all.filter(({ distanceM }) => distanceM !== null)
  const choice = withDistance.length > 1
  const measure: Measure = logType === 'duration' ? 'hold' : choice ? picked : 'time'
  const unit = data.units.get(entry.id) ?? 'kg'
  const listed = measure === 'distance' ? withDistance : all

  return (
    <>
      <PageHeader
        back={{ href: '/progress', label: tProgress('title') }}
        title={exerciseName(entry, locale)}
        line={
          <>
            {tMuscle(entry.muscle)} · {tEquipment(entry.equipment)}
            {all.length > 0 && ` · ${t('workouts', { count: all.length })}`}
          </>
        }
      />
      {logType === 'cardio' && choice && (
        <SegmentedControl
          label={t('measureLabel')}
          options={['time', 'distance'] as const}
          value={picked}
          onChange={(next) => {
            setPicked(next)
            setSwitched(true)
          }}
          optionLabel={(option) => t(`measure.${option}`)}
        />
      )}
      <TimedReadingCard
        key={measure}
        {...recentSpan(listed, today)}
        entry={entry}
        today={today}
        measure={measure}
        unit={unit}
        draw={!switched}
      />
      {all.length > 0 && <TimedBests points={all} entry={entry} logType={logType} unit={unit} />}
      {all.length > 0 && (
        <RecentTimed points={listed} entry={entry} measure={measure} unit={unit} />
      )}
    </>
  )
}

type Unit = Parameters<typeof distanceUnitFor>[0]

// The figure of a point that the measure does not show: a hold's added load,
// cardio's distance beside its time or its time beside its distance. Empty when
// there is none, so the number above it is not repeated.
function useBeside(measure: Measure, entry: LibraryEntry, unit: Unit) {
  const t = useTranslations('workout')
  const { cells } = setTextFor(entry, unit, t)
  const { distanceUnit } = measured('distance', unit)
  return (point: TimedPoint) => {
    if (measure === 'hold') {
      if (point.weightKg <= 0) return ''
      return `${cells({ ...point, reps: 0, level: null })[0] ?? ''} ${t(`unit.${unit}`)}`
    }
    if (measure === 'distance') return formatClock(point.durationS)
    if (point.distanceM === null) return ''
    return `${String(fromMeters(point.distanceM, distanceUnit))} ${t(`distanceUnit.${distanceUnit}`)}`
  }
}

// The value of a point by the measure (seconds, or the distance in the
// exercise's unit), and how it reads.
function measured(measure: Measure, unit: Unit) {
  const distanceUnit = distanceUnitFor(unit)
  const value = (point: TimedPoint) =>
    measure === 'distance' ? fromMeters(point.distanceM ?? 0, distanceUnit) : point.durationS
  const format = (shown: number) =>
    measure === 'distance' ? String(Math.round(shown * 100) / 100) : formatClock(shown)
  return { value, format, distanceUnit }
}

/**
 * The page's main card: the latest value with a line under it (the workout it
 * comes from and the change since the first one shown), the chart and, for a
 * hold, its legend. Reading the chart puts that workout in the header.
 */
function TimedReadingCard({
  entry,
  points,
  from,
  today,
  measure,
  unit,
  draw,
}: {
  entry: LibraryEntry
  points: readonly TimedPoint[]
  from: LocalDate
  today: LocalDate
  measure: Measure
  unit: Unit
  draw: boolean
}) {
  const t = useTranslations('progress.strength')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const beside = useBeside(measure, entry, unit)
  const { value, format, distanceUnit } = measured(measure, unit)
  const [reading, setReading] = useState<number | null>(null)

  const latest = points.at(-1)
  if (latest === undefined) {
    return (
      <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
        <p className="text-body text-ink-2">{t('none')}</p>
        <ButtonLink kind="second" href="/workout">
          {t('start')}
        </ButtonLink>
      </section>
    )
  }

  const first = points[0] ?? latest
  const read = reading === null ? undefined : points[reading]
  const shown = read ?? latest
  const change = value(latest) - value(first)
  const sign = change > 0 ? '+' : change < 0 ? '−' : '±'
  const unitText = measure === 'distance' ? tWorkout(`distanceUnit.${distanceUnit}`) : ''
  const date = (day: LocalDate) => (day === today ? t('today') : formatShortDay(day, locale))
  const since = `${t('since', { date: formatShortDay(first.localDate, locale) })} ${sign}${format(Math.abs(change))}${unitText && ` ${unitText}`}`
  const spanDays = (Date.parse(`${today}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000

  let label
  let sub
  if (read !== undefined) {
    label = read.record
      ? t('readingRecord', { date: formatDay(read.localDate, locale) })
      : formatDay(read.localDate, locale)
    sub = <p className="num text-label text-ink-2">{beside(read) || NO_BREAK_SPACE}</p>
  } else {
    label = t('latestLabel', { measure: t(`measure.${measure}`), date: date(latest.localDate) })
    if (points.length < 2) {
      sub = <p className="text-label text-ink-2">{t('needMore')}</p>
    } else if (measure === 'hold' && latest.weightKg === first.weightKg) {
      sub = (
        <Verdict
          tone={change > 0 ? 'ok' : 'plain'}
          word={change > 0 ? t('rising') : t('notRising')}
        >
          {joined(beside(latest), since)}
        </Verdict>
      )
    } else {
      // Cardio, or a hold whose added load changed: the times are not a verdict.
      sub = <p className="num text-label text-ink-2">{joined(beside(latest), since)}</p>
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-group bg-surface p-16">
      <h2 className="text-label text-ink-2">{label}</h2>
      <p className="flex items-baseline gap-4 pt-4">
        <span className="num text-title">
          {read === undefined ? (
            <RollingNumber value={format(value(shown))} />
          ) : (
            format(value(shown))
          )}
        </span>
        <span className="text-label text-ink-2">{unitText}</span>
      </p>
      {sub}
      {points.length > 1 && (
        <>
          <motion.div
            className="pt-8"
            initial={draw ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={fade}
          >
            <StrengthChart
              points={points}
              value={value}
              from={from}
              to={today}
              xLabels={[
                formatShortDay(from, locale),
                formatShortDay(addDays(from, Math.round(spanDays / 2)), locale),
                t('today'),
              ]}
              yFormat={format}
              domain={measure === 'distance' ? niceDomain : clockDomain}
              label={t(measure === 'hold' ? 'timedChartLabel' : 'cardioChartLabel')}
              reading={reading}
              onRead={setReading}
              draw={draw}
            />
          </motion.div>
          {measure === 'hold' && (
            <div className="pt-8">
              <StrengthLegend />
            </div>
          )}
        </>
      )}
    </section>
  )
}

// The longest time (with its added load for a hold), the farthest distance of
// a cardio exercise that has one, and the workout count, over all workouts.
function TimedBests({
  points,
  entry,
  logType,
  unit,
}: {
  points: readonly TimedPoint[]
  entry: LibraryEntry
  logType: Exclude<LogType, 'weight_reps'>
  unit: Unit
}) {
  const t = useTranslations('progress.strength')
  const tWorkout = useTranslations('workout')
  const text = setTextFor(entry, unit, tWorkout)
  const { distanceUnit } = measured('distance', unit)
  // Between equal times the heavier load, as `timedHistory` picks within a workout.
  const longest = points.reduce(
    (top, point) =>
      point.durationS > top.durationS ||
      (point.durationS === top.durationS && point.weightKg > top.weightKg)
        ? point
        : top,
    {
      durationS: 0,
      weightKg: 0,
    },
  )
  const farthest = Math.max(0, ...points.map(({ distanceM }) => distanceM ?? 0))
  const load =
    longest.weightKg > 0
      ? text.cells({ ...longest, reps: 0, distanceM: null, level: null })[0]
      : undefined
  const items = [
    {
      key: 'mostTime',
      label: logType === 'duration' ? t('measure.hold') : t('mostTime'),
      value: formatClock(longest.durationS),
      unit: '',
      detail: load === undefined ? '' : `${load} ${tWorkout(`unit.${unit}`)}`,
    },
    ...(farthest > 0
      ? [
          {
            key: 'longestDistance',
            label: t('longestDistance'),
            value: String(fromMeters(farthest, distanceUnit)),
            unit: tWorkout(`distanceUnit.${distanceUnit}`),
            detail: '',
          },
        ]
      : []),
    {
      key: 'count',
      label: t('bests.count'),
      value: points.length.toString(),
      unit: t('timesUnit'),
      detail: '',
    },
  ]
  return (
    <section className="rounded-group bg-surface p-16">
      <dl className="grid grid-cols-3 gap-12">
        {items.map((item) => (
          <div key={item.key} className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="text-label text-ink-2">
              {item.label}
              {item.detail !== '' && <span className="num block">{item.detail}</span>}
            </dt>
            <dd>
              <span className="flex items-baseline gap-4 whitespace-nowrap">
                <span className="num text-section">{item.value}</span>
                <span className="text-label text-ink-2">{item.unit}</span>
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

// The latest workouts as a list, newest first, by the measure: the date, a
// record tag, the other figure in grey and the measured one.
function RecentTimed({
  points,
  entry,
  measure,
  unit,
}: {
  points: readonly TimedPoint[]
  entry: LibraryEntry
  measure: Measure
  unit: Unit
}) {
  const t = useTranslations('progress.strength')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const beside = useBeside(measure, entry, unit)
  const { value, format, distanceUnit } = measured(measure, unit)
  return (
    <section className="rounded-group bg-surface px-16 pt-16 pb-4">
      <div className="flex justify-between gap-12 pb-8 text-label text-ink-2">
        <h2>{measure === 'hold' ? t('recent') : t('recentTotals')}</h2>
        <span>{t(`measure.${measure}`)}</span>
      </div>
      <ul>
        {points
          .slice(-RECENT_LISTED)
          .toReversed()
          .map((point) => (
            <li
              key={point.workoutId}
              className="flex items-center justify-between gap-12 border-t border-line py-12"
            >
              <span className="flex items-center gap-8 text-body">
                {formatShortDay(point.localDate, locale)}
                {point.record && <RecordTag>{t('record')}</RecordTag>}
              </span>
              <span className="flex items-baseline gap-16">
                <span className="num text-label text-ink-2">{beside(point)}</span>
                <span className="num min-w-40 text-right text-body font-semibold">
                  {format(value(point))}
                  {measure === 'distance' && ` ${tWorkout(`distanceUnit.${distanceUnit}`)}`}
                </span>
              </span>
            </li>
          ))}
      </ul>
    </section>
  )
}
