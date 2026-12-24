'use client'

import { useLocale, useTranslations } from 'next-intl'

import { exerciseName } from '@/features/exercises/library'
import { useToday } from '@/i18n/use-today'
import { Chevron } from '@/ui/chevron'
import { PressableLink } from '@/ui/pressable'

import { useMilestoneText } from './milestone-text'
import { type JourneyView, useJourney } from './use-journey'

/**
 * The card at the top of Progress that opens "Since day one": the day count,
 * the weight change, the most trained lift's change, the workouts, and the
 * latest milestone. Hidden before the first finished workout.
 */
export function JourneyCard() {
  const today = useToday()
  const view = useJourney(today)
  if (view === undefined || view === null) return null
  return <JourneyCardBody view={view} />
}

function JourneyCardBody({ view }: { view: JourneyView }) {
  const t = useTranslations('journey')
  const locale = useLocale()
  const text = useMilestoneText(view)
  const { journey } = view
  const signed = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', signDisplay: 'exceptZero' })
  const lift = journey.lifts[0]
  const liftEntry = lift === undefined ? undefined : view.exercises.get(lift.exerciseId)
  const latest = view.milestones.reached[0]
  const changeKg = journey.weight?.changeKg ?? null

  const stats = [
    { label: t('card.weight'), value: changeKg === null ? '–' : `${signed.format(changeKg)} kg` },
    ...(lift === undefined || liftEntry === undefined
      ? []
      : [{ label: exerciseName(liftEntry, locale), value: percent.format(lift.change) }]),
    { label: t('card.workouts'), value: t('card.workoutsValue', { count: journey.workouts }) },
  ]

  return (
    <PressableLink
      href="/progress/journey"
      aria-label={t('card.open', {
        day: journey.day,
        stats: [
          ...stats.map(({ label, value }) => `${label} ${value}`),
          ...(latest === undefined ? [] : [`${t('card.latest')} ${text.goal(latest)}`]),
        ].join(t('card.statJoin')),
      })}
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <span className="flex items-center justify-between gap-12 text-label text-ink-2">
        {t('card.label')}
        <span className="text-ink-3">
          <Chevron direction="right" />
        </span>
      </span>
      <span className="flex items-baseline gap-4">
        <span className="text-body font-semibold">{t('dayBefore')}</span>
        <span className="num text-title">{journey.day}</span>
        <span className="text-body font-semibold">{t('dayAfter')}</span>
      </span>
      <span className="grid grid-cols-3 gap-12 border-t border-line pt-12">
        {stats.map(({ label, value }) => (
          <span key={label} className="flex min-w-0 flex-col">
            <span className="num text-body font-semibold">{value}</span>
            <span className="truncate text-label text-ink-2">{label}</span>
          </span>
        ))}
      </span>
      {latest !== undefined && (
        <span className="flex items-center gap-8 text-label text-ink-2">
          <span className="size-4 shrink-0 rounded-full bg-accent" aria-hidden />
          <span className="shrink-0 text-accent">{t('card.latest')}</span>
          <span className="min-w-0">{text.goal(latest)}</span>
        </span>
      )}
    </PressableLink>
  )
}
