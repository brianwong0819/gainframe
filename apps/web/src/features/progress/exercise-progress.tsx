'use client'

import {
  currentLighterWeek,
  displayWeight,
  exerciseLogType,
  type LocalDate,
  planSetAdvice,
  type Plateau,
  plateauSpan,
  plateauVerdict,
  type StandingPoint,
  type StrengthMeasure,
  type StrengthPoint,
  strengthHistory,
  type WeightUnit,
  type WorkoutSet,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useState } from 'react'

import { findLibraryEntry, exerciseName } from '@/features/exercises/library'
import { readPlanRows, usePlanSets } from '@/features/plans/plan-sets'
import { formatDay, formatShortDay } from '@/features/history/dates'
import { LighterWeekCard } from '@/features/workout/lighter-week-card'
import { formatSetWeight, isBodyweight } from '@/features/workout/exercise-info'
import { StrengthStandingSection } from '@/features/standing/standing'
import { useStandingHistory } from '@/features/standing/use-standing'
import { lighterWeeks } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { useToday } from '@/i18n/use-today'
import { BackLink } from '@/ui/back-link'
import { CrossFade } from '@/ui/cross-fade'
import { SegmentedControl } from '@/ui/segmented-control'
import { SettleGate } from '@/ui/settle-gate'
import { Verdict } from '@/ui/verdict'

import { PlateauCard } from './plateau-card'
import { ReadingHeader, useAxisDays, useReading } from './chart-reading'
import { BestsCard, NoWorkoutsCard, RecentCard } from './exercise-cards'
import { StrengthChart, StrengthLegend } from './strength-chart'
import { TimedProgress } from './timed-progress'
import { recentSpan, type StrengthData, strengthSpan, useStrengthData } from './use-strength'
import { PageHeader } from '@/ui/page-header'

const weightMeasures = ['e1rm', 'heaviest'] as const

// What the chart shows: a measure of the sets, or the place among
// powerlifters over time (M8-03).
type ChartMeasure = StrengthMeasure | 'standing'

// `beyond` marks a standing past an end of the norms table.
type ChartPoint = StrengthPoint & Partial<Pick<StandingPoint, 'beyond'>>

const beyondSign = { below: '<', above: '>' } as const

// How a set's load reads ("70 kg", "+10 kg", or the bodyweight label), and the whole set
// ("70 kg × 6").
function useSetText(unit: WeightUnit, bodyweight: boolean) {
  const tWorkout = useTranslations('workout')
  const load = (set: WorkoutSet) => {
    const weight = formatSetWeight(set.weightKg, unit, bodyweight, tWorkout('bodyweight'))
    return bodyweight && set.weightKg === 0 ? weight : `${weight} ${tWorkout(`unit.${unit}`)}`
  }
  return { load, set: (set: WorkoutSet) => `${load(set)} × ${set.reps.toString()}` }
}

/**
 * The exercise page ("Progress charts" in docs/design/progress.md):
 * `/progress/exercise#<exercise id>`. A control between estimated 1RM and the
 * heaviest set (a bodyweight exercise shows the most reps only), the card with
 * the latest value and the chart, the exercise's bests, and its recent workouts.
 */
export function ExerciseProgress({ exerciseId }: { exerciseId: string | null }) {
  const t = useTranslations('progress.strength')
  const tProgress = useTranslations('progress')
  const tMuscle = useTranslations('muscle')
  const tEquipment = useTranslations('equipment')
  const locale = useLocale()
  const today = useToday()
  const [picked, setPicked] = useState<ChartMeasure>('e1rm')
  const [switched, setSwitched] = useState(false)
  const data = useStrengthData()
  const planRows = useLiveQuery(readPlanRows)
  const planSets = usePlanSets()
  const standings = useStandingHistory(exerciseId)
  const back = { href: '/progress', label: tProgress('title') }
  if (data === undefined || planRows === undefined || standings === undefined)
    return <BackLink {...back} />

  const entry = exerciseId === null ? undefined : findLibraryEntry(exerciseId, data.custom)
  if (entry === undefined || exerciseId === null) {
    return (
      <>
        <BackLink {...back} />
        <p className="text-body text-ink-2">{t('notFound')}</p>
      </>
    )
  }
  const logType = exerciseLogType(entry)
  if (logType !== 'weight_reps') {
    return <TimedProgress data={data} entry={entry} logType={logType} />
  }
  const bodyweight = isBodyweight(entry.equipment)
  // A line needs two days; a deleted workout can leave fewer.
  const options = standings.length > 1 ? ([...weightMeasures, 'standing'] as const) : weightMeasures
  const shown = options.find((option) => option === picked) ?? 'e1rm'
  const measure: ChartMeasure = bodyweight ? 'reps' : shown
  const unit = data.units.get(exerciseId) ?? 'kg'
  const span =
    measure === 'standing'
      ? recentSpan(standings, today)
      : strengthSpan(data, exerciseId, measure, today)
  const estimates = bodyweight ? span.all : strengthSpan(data, exerciseId, 'e1rm', today).all
  const count = measure === 'standing' ? estimates.length : span.all.length
  const verdict = plateauVerdict({
    log: data,
    exercise: entry,
    points: estimates,
    today,
  })
  const lighterWeek = currentLighterWeek(data.lighterWeeks, today)
  const moreSets = verdict?.advice.kind === 'moreSets' ? verdict.advice : null

  return (
    <>
      <PageHeader
        back={back}
        title={exerciseName(entry, locale)}
        line={
          <>
            {tMuscle(entry.muscle)} · {tEquipment(entry.equipment)}
            {count > 0 && ` · ${t('workouts', { count })}`}
          </>
        }
      />
      {/* The standing reads more than the page does; shown together, it pushes nothing down. */}
      <SettleGate>
        {!bodyweight && count > 1 && (
          <SegmentedControl
            label={t('measureLabel')}
            options={options}
            value={shown}
            onChange={(next) => {
              setPicked(next)
              setSwitched(true)
            }}
            optionLabel={(option) => t(`measure.${option}`)}
          />
        )}
        <StrengthReadingCard
          points={span.points}
          from={span.from}
          today={today}
          measure={measure}
          unit={unit}
          bodyweight={bodyweight}
          draw={!switched}
          flat={
            (measure === 'e1rm' || measure === 'reps') && verdict !== null ? verdict.plateau : null
          }
        />
        {lighterWeek !== null && <LighterWeekCard week={lighterWeek} today={today} />}
        {verdict !== null && (
          <PlateauCard
            exerciseId={exerciseId}
            exerciseName={exerciseName(entry, locale)}
            verdict={verdict}
            planSets={
              moreSets &&
              planSetAdvice({
                ...data,
                ...planRows,
                muscle: moreSets.muscle,
                exerciseId,
                addSets: moreSets.addSets,
                ...plateauSpan(verdict.plateau, today),
              })
            }
            custom={data.custom}
            onApplySets={planSets.apply}
            onStartLighterWeek={() => {
              void lighterWeeks.start(deviceTimeZone())
            }}
          />
        )}
        <StrengthStandingSection
          exerciseId={exerciseId}
          className="rounded-group bg-surface p-16"
        />
        {count > 0 && (
          <ExerciseBests
            data={data}
            exerciseId={exerciseId}
            count={count}
            unit={unit}
            bodyweight={bodyweight}
          />
        )}
        {count > 0 && (
          <RecentWorkouts points={span.all} measure={measure} unit={unit} bodyweight={bodyweight} />
        )}
      </SettleGate>
      {planSets.toast}
    </>
  )
}

function useValueFormat(measure: ChartMeasure, unit: WeightUnit) {
  const locale = useLocale()
  const tWorkout = useTranslations('workout')
  const t = useTranslations('progress.strength')
  const [tenth] = useState(
    () => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  )
  const [plain] = useState(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }))
  // A point's value in the shown unit: kg or lb, or reps.
  const value = useCallback(
    (point: StrengthPoint) =>
      measure === 'reps' || measure === 'standing' ? point.value : displayWeight(point.value, unit),
    [measure, unit],
  )
  const format = useCallback(
    (shown: number) => {
      if (measure === 'standing') return Math.round(shown).toString()
      return measure === 'e1rm' ? tenth.format(shown) : plain.format(shown)
    },
    [measure, tenth, plain],
  )
  // A point's value as text: "72.5", or "<5" for a standing under the table.
  const text = (point: ChartPoint) =>
    `${point.beyond ? beyondSign[point.beyond] : ''}${format(value(point))}`
  const unitText =
    measure === 'reps' ? t('repsUnit') : measure === 'standing' ? '%' : tWorkout(`unit.${unit}`)
  return { value, format, text, unitText }
}

/**
 * The page's main card: the latest value with a verdict line (the set it
 * comes from and the change since the first workout shown), the chart and its
 * legend. Reading the chart puts that workout in the header. The reading lives
 * here, so a drag re-renders this card only; a new measure ends it.
 */
function StrengthReadingCard({
  points,
  from,
  today,
  measure,
  unit,
  bodyweight,
  draw,
  flat,
}: {
  points: readonly ChartPoint[]
  from: LocalDate
  today: LocalDate
  measure: ChartMeasure
  unit: WeightUnit
  bodyweight: boolean
  draw: boolean
  // The plateau, shown in the verdict line and shaded on the chart; null when
  // the estimated 1RM is not flat or another measure is shown.
  flat: Plateau | null
}) {
  const t = useTranslations('progress.strength')
  const locale = useLocale()
  const { set: setText } = useSetText(unit, bodyweight)
  const { value, format, text, unitText } = useValueFormat(measure, unit)
  const [reading, setReading] = useReading(measure)
  const xLabels = useAxisDays(from, today, t('today'))

  const latest = points.at(-1)
  if (latest === undefined) return <NoWorkoutsCard />

  const first = points[0] ?? latest
  const read = reading === null ? undefined : points[reading]
  const shown = read ?? latest
  const change = value(latest) - value(first)
  // Left out when an end is past the norms table: how far is not known.
  const signed = `${change > 0 ? '+' : change < 0 ? '−' : '±'}${format(Math.abs(change))}`
  const date = (day: LocalDate) => (day === today ? t('today') : formatShortDay(day, locale))

  let label
  let sub
  if (read !== undefined) {
    label = read.record
      ? t('readingRecord', { date: formatDay(read.localDate, locale) })
      : formatDay(read.localDate, locale)
    sub = <p className="num text-label text-ink-2">{setText(read.set)}</p>
  } else if (points.length < 2) {
    label = t('latestLabel', { measure: t(`measure.${measure}`), date: date(latest.localDate) })
    sub = <p className="text-label text-ink-2">{t('needMore')}</p>
  } else {
    label = t('latestLabel', { measure: t(`measure.${measure}`), date: date(latest.localDate) })
    sub = (
      <Verdict
        tone={flat !== null ? 'attention' : change > 0 ? 'ok' : 'plain'}
        word={
          flat !== null
            ? t('flatWeeks', { weeks: Math.floor(flat.days / 7) })
            : change > 0
              ? t('rising')
              : t('notRising')
        }
      >
        {setText(latest.set) +
          (first.beyond || latest.beyond
            ? ''
            : ` · ${t('since', { date: formatShortDay(first.localDate, locale) })} ${signed} ${unitText}`)}
      </Verdict>
    )
  }

  return (
    <section className="flex flex-col gap-4 rounded-group bg-surface p-16">
      <ReadingHeader label={label} value={text(shown)} unit={unitText} rolls={read === undefined}>
        {sub}
      </ReadingHeader>
      {points.length > 1 && (
        <>
          <CrossFade id={measure} className="pt-8">
            <StrengthChart
              points={points}
              value={value}
              from={from}
              to={today}
              xLabels={xLabels}
              yFormat={format}
              reading={reading}
              onRead={setReading}
              draw={draw}
              flatFrom={flat === null ? null : flat.flatSince > from ? flat.flatSince : from}
            />
          </CrossFade>
          <div className="pt-8">
            <StrengthLegend />
          </div>
        </>
      )}
    </section>
  )
}

// The heaviest set, the most reps and the workout count, over all workouts.
function ExerciseBests({
  data,
  exerciseId,
  count,
  unit,
  bodyweight,
}: {
  data: StrengthData
  exerciseId: string
  count: number
  unit: WeightUnit
  bodyweight: boolean
}) {
  const t = useTranslations('progress.strength')
  const tWorkout = useTranslations('workout')
  const { load } = useSetText(unit, bodyweight)
  const weight = (set: WorkoutSet) =>
    formatSetWeight(set.weightKg, unit, bodyweight, tWorkout('bodyweight'))
  const unitText = tWorkout(`unit.${unit}`)
  const best = (measure: StrengthMeasure) =>
    strengthHistory({ exerciseId, workouts: data.workouts, sets: data.sets, measure }).reduce<
      StrengthPoint | undefined
    >((top, point) => (top === undefined || point.value > top.value ? point : top), undefined)
  const heaviest = best('heaviest')
  const reps = best('reps')
  const heavy = heaviest?.set
  const items = [
    {
      label: t('bests.heaviest'),
      value: heavy === undefined ? '–' : weight(heavy),
      unit: heavy === undefined || (bodyweight && heavy.weightKg === 0) ? '' : unitText,
      detail: '',
    },
    {
      label: t('bests.mostReps'),
      value: reps === undefined ? '–' : reps.set.reps.toString(),
      unit: t('repsUnit'),
      detail: reps === undefined ? '' : `× ${load(reps.set)}`,
    },
    { label: t('bests.count'), value: count.toString(), unit: t('timesUnit'), detail: '' },
  ]
  return <BestsCard items={items} />
}

// The latest workouts, each with its best set and that set's value.
function RecentWorkouts({
  points,
  measure,
  unit,
  bodyweight,
}: {
  points: readonly ChartPoint[]
  measure: ChartMeasure
  unit: WeightUnit
  bodyweight: boolean
}) {
  const t = useTranslations('progress.strength')
  const { set: setText } = useSetText(unit, bodyweight)
  const { text } = useValueFormat(measure, unit)
  return (
    <RecentCard
      title={t('recent')}
      measureLabel={t(`measure.${measure}`)}
      points={points}
      detail={(point) => setText(point.set)}
      value={measure === 'reps' ? null : text}
    />
  )
}
