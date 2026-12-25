'use client'

import { displayWeight, formatClock, type StrengthPoint } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { Fragment, type ReactNode, useState } from 'react'

import { exerciseName } from '@/features/exercises/library'
import { useToday } from '@/i18n/use-today'
import { ButtonLink } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { Pressable, PressableLink } from '@/ui/pressable'
import { Sparkline } from '@/ui/sparkline'

import { type Lift, lifts, type TimedLift, timedLifts } from './lifts'
import { at } from './strength-chart'
import { type StrengthData, useStrengthData } from './use-strength'

// The card lists the stalled and the most trained exercises; the rest open on a tap.
const LISTED = 3

/**
 * The strength card of the Progress page ("Progress charts" in
 * docs/design/progress.md): a stalled lift first, then the most trained
 * exercises, each with its measure
 * (estimated 1RM, or the most reps for a bodyweight exercise), a small line
 * of its best sets, the latest value and the change over the span; each row
 * opens the exercise page. Before any exercise has been done it is the
 * first-days version with a button to the Workout tab. `footer` closes the
 * card: the lifts' places among powerlifters.
 */
export function StrengthCard({ footer }: { footer: ReactNode }) {
  const t = useTranslations('progress.strength')
  const today = useToday()
  const [expanded, setExpanded] = useState(false)
  const data = useStrengthData()
  if (data === undefined) return null
  const strength = lifts(data, today)
  const timed = timedLifts(data, today)
  // Holds and cardio come after the lifts, so they never move one.
  const all = [...strength, ...timed]

  if (all.length === 0) {
    return (
      <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
        <h2 className="text-label text-ink-2">{t('heading')}</h2>
        <p className="text-body text-ink-2">{t('empty')}</p>
        <ButtonLink kind="second" href="/workout">
          {t('start')}
        </ButtonLink>
      </section>
    )
  }

  const shown = expanded ? all : all.slice(0, LISTED)
  const timedOnly = strength.length === 0
  return (
    <section className="flex flex-col rounded-group bg-surface px-16 pt-16">
      <div className="flex justify-between gap-12 pb-8 text-label text-ink-2">
        <h2>{t(timedOnly ? 'timedHeading' : 'heading')}</h2>
        <span>{t('changeHeading')}</span>
      </div>
      <ul>
        {shown.map((lift, index) =>
          'logType' in lift ? (
            <Fragment key={lift.entry.id}>
              {!timedOnly && index === strength.length && (
                <li className="border-t border-line pt-12 text-label text-ink-2">
                  {t('timedSubheading')}
                </li>
              )}
              <TimedRow lift={lift} data={data} added={index >= LISTED} />
            </Fragment>
          ) : (
            <LiftRow key={lift.entry.id} lift={lift} data={data} added={index >= LISTED} />
          ),
        )}
      </ul>
      {all.length > LISTED && !expanded ? (
        <Pressable
          onClick={() => {
            setExpanded(true)
          }}
          className="flex items-center justify-between gap-12 border-t border-line py-12 text-left text-body font-medium text-ink-2"
        >
          {t('showAll', { count: all.length })}
          <Chevron direction="right" />
        </Pressable>
      ) : (
        <div className="pb-4" />
      )}
      {footer}
    </section>
  )
}

// `added` marks a row that "show all" brought in.
function LiftRow({ lift, data, added }: { lift: Lift; data: StrengthData; added: boolean }) {
  const t = useTranslations('progress.strength')
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  const { entry, measure, points } = lift
  const unit = data.units.get(entry.id) ?? 'kg'
  const value = (point: StrengthPoint) =>
    measure === 'reps' ? point.value : displayWeight(point.value, unit)
  const digits = measure === 'e1rm' ? 1 : 0
  const number = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  const latest = points.at(-1)
  const first = points[0]
  if (latest === undefined || first === undefined) return null
  const unitText = measure === 'reps' ? t('repsUnit') : tWorkout(`unit.${unit}`)
  const change = value(latest) - value(first)
  const name = exerciseName(entry, locale)
  const latestText = `${number.format(value(latest))} ${unitText}`
  const changeText =
    lift.stalled !== null
      ? t('flatWeeks', { weeks: lift.stalled.weeks })
      : points.length < 2
        ? t('onceShort')
        : `${change > 0 ? '+' : change < 0 ? '−' : '±'}${number.format(Math.abs(change))} ${unitText}`

  return (
    <li className={`border-t border-line ${added ? 'animate-reveal' : ''}`}>
      <PressableLink
        href={`/progress/exercise#${entry.id}`}
        aria-label={t('rowLabel', { name, latest: latestText, change: changeText })}
        className="flex items-center justify-between gap-12 py-12"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-body font-semibold">{name}</span>
          <span className="text-label text-ink-2">{t(`measure.${measure}`)}</span>
        </span>
        {points.length > 1 && (
          <Sparkline
            points={points.map((point) => ({ x: at(point.localDate), y: value(point) }))}
            dotClassName={latest.record ? 'fill-accent' : 'fill-ink'}
          />
        )}
        <span className="flex shrink-0 flex-col items-end">
          <span className="num text-body font-semibold">
            {number.format(value(latest))}{' '}
            <span className="text-label font-normal text-ink-2">{unitText}</span>
          </span>
          <span
            className={
              lift.stalled === null
                ? 'num text-label text-ink-2'
                : 'text-label font-semibold text-short'
            }
          >
            {changeText}
          </span>
        </span>
      </PressableLink>
    </li>
  )
}

// A hold by its longest time, a cardio exercise by its time, both in clock text.
function TimedRow({ lift, data, added }: { lift: TimedLift; data: StrengthData; added: boolean }) {
  const t = useTranslations('progress.strength')
  const locale = useLocale()
  const { entry, logType, points } = lift
  const latest = points.at(-1)
  const first = points[0]
  if (latest === undefined || first === undefined) return null
  const change = latest.durationS - first.durationS
  const name = exerciseName(entry, locale)
  const latestText = formatClock(latest.durationS)
  const changeText =
    points.length < 2
      ? t('onceShort')
      : `${change > 0 ? '+' : change < 0 ? '−' : '±'}${formatClock(Math.abs(change))}`
  return (
    <li className={`border-t border-line ${added ? 'animate-reveal' : ''}`}>
      <PressableLink
        href={`/progress/exercise#${entry.id}`}
        aria-label={t('timedRowLabel', { name, latest: latestText, change: changeText })}
        className="flex items-center justify-between gap-12 py-12"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="line-clamp-2 text-body font-semibold">{name}</span>
          <span className="text-label text-ink-2">
            {t(`measure.${logType === 'duration' ? 'hold' : 'time'}`)}
            {logType === 'duration' && latest.weightKg > 0 && (
              <span className="num">
                {' '}
                · +{displayWeight(latest.weightKg, data.units.get(entry.id) ?? 'kg')}{' '}
                {data.units.get(entry.id) ?? 'kg'}
              </span>
            )}
          </span>
        </span>
        {points.length > 1 && (
          <Sparkline
            points={points.map((point) => ({ x: at(point.localDate), y: point.durationS }))}
            dotClassName={latest.record ? 'fill-accent' : 'fill-ink'}
          />
        )}
        <span className="flex shrink-0 flex-col items-end">
          <span className="num text-body font-semibold">{latestText}</span>
          <span className="num text-label text-ink-2">{changeText}</span>
        </span>
      </PressableLink>
    </li>
  )
}
