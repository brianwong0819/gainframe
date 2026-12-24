'use client'

import {
  addDays,
  displayWeight,
  domainConfig,
  type FunBar,
  type FunFact,
  type FunLabel,
  type FunValues,
  localDateSchema,
  pickFunFact,
  type WeightUnit,
} from '@gainframe/shared'
import { useLocale, useMessages, useTranslations } from 'next-intl'
import { useState } from 'react'

import { exerciseName } from '@/features/exercises/library'
import { formatShortDay, formatWeekday } from '@/features/history/dates'
import { Pressable } from '@/ui/pressable'

import { factKeys } from './fact-keys'
import { FunFactGraphic } from './fun-fact-graphic'
import { readRecentFacts, rememberFact } from './recent-facts'
import type { JourneyView } from './use-journey'

// A Monday, so day 1 to 7 of a fact's `day` value is Monday to Sunday.
const MONDAY = localDateSchema.parse('2026-01-05')

/**
 * "Put another way" ("Since day one" in docs/design/journey.md): one of the user's
 * eligible fun facts at random, never one of the last few shown, with
 * "Another" for another, its graphic and how it was worked out.
 */
export function FunFactCard({ view }: { view: JourneyView }) {
  const t = useTranslations('journey.funFacts')
  const keys = factKeys(useMessages().journey.funFacts)
  const values = useFactValues(view)
  const [fact, setFact] = useState<FunFact | null>(() => {
    const picked = pickFunFact(view.funFacts, readRecentFacts(), Math.random())
    if (picked !== null) rememberFact(picked.id)
    return picked
  })
  // A fact that no longer holds after an edit gives way to another.
  const shown =
    fact !== null && view.funFacts.some(({ id }) => id === fact.id)
      ? (view.funFacts.find(({ id }) => id === fact.id) ?? null)
      : pickFunFact(view.funFacts, readRecentFacts(), 0)

  if (shown === null) {
    return (
      <section className="flex flex-col gap-8">
        <h2 className="px-4 text-label font-semibold text-ink-2">{t('heading')}</h2>
        <p className="rounded-group bg-surface p-16 text-body text-ink-2">{t('empty')}</p>
      </section>
    )
  }

  const { id } = shown
  if (!keys.isFact(id)) return null
  const filled = values(shown)
  // A bar's label filled like the fact: an exercise id becomes its name, a
  // weekday number its name.
  const labelValues = ({ values: own }: FunLabel): FilledValues =>
    own === undefined ? {} : values({ ...shown, values: own })
  return (
    <section className="flex flex-col gap-8">
      <h2 className="px-4 text-label font-semibold text-ink-2">{t('heading')}</h2>
      <div className="flex flex-col rounded-group bg-surface px-16 pb-16">
        <div className="flex items-center justify-between gap-12">
          <span className="text-label text-ink-2">{t(`group.${shown.group}`)}</span>
          {view.funFacts.length > 1 && (
            <Pressable
              onClick={() => {
                const next = pickFunFact(view.funFacts, readRecentFacts(), Math.random())
                if (next !== null) rememberFact(next.id)
                setFact(next)
              }}
              className="-mr-8 px-8 py-12 text-label font-semibold text-accent"
            >
              {t('next')}
            </Pressable>
          )}
        </div>
        <div key={shown.id} className="flex flex-col gap-8">
          <p data-testid="fun-fact-title" className="text-section">
            {t(`fact.${id}.title`, filled)}
          </p>
          <p className="text-body">{t(`fact.${id}.body`, filled)}</p>
          <FunFactGraphic
            fact={shown}
            id={id}
            values={filled}
            label={(label: FunLabel) =>
              keys.isLabel(label.key) ? t(`labels.${label.key}`, labelValues(label)) : ''
            }
            barValue={(bar: FunBar) =>
              t(`barUnit.${bar.unit}`, { value: bar.value, unit: filled.unit ?? '' })
            }
          />
        </div>
        <p className="mt-12 border-t border-line pt-12 text-label text-ink-3">
          {t('basis', { basis: t(`fact.${id}.basis`, filled) })}
        </p>
      </div>
    </section>
  )
}

export type FilledValues = Record<string, string | number>

/**
 * A fact's values ready for its wording: an exercise id becomes `name`, a
 * date its short form, a weekday number its name, an hour a clock time, and
 * the kilograms of a lift the exercise's own unit, given as `unit`.
 */
export function useFactValues(view: JourneyView): (fact: FunFact) => FilledValues {
  const locale = useLocale()
  const tWorkout = useTranslations('workout')
  const clock = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  })
  return (fact) => {
    const { values } = fact
    const exerciseId = typeof values.exerciseId === 'string' ? values.exerciseId : null
    const entry = exerciseId === null ? undefined : view.exercises.get(exerciseId)
    // Plates are a fact about kilogram plates, whatever the lift's unit.
    const unit: WeightUnit =
      fact.id === 'platesAdded' || exerciseId === null ? 'kg' : (view.units.get(exerciseId) ?? 'kg')
    const filled: FilledValues = {
      per: domainConfig.journey.streakWorkouts,
      unit: tWorkout(`unit.${unit}`),
      name: entry === undefined ? '' : exerciseName(entry, locale),
    }
    for (const [key, value] of Object.entries(values)) filled[key] = fill(key, value, unit)
    if (typeof values.date === 'string') {
      filled.date = formatShortDay(localDateSchema.parse(values.date), locale)
    }
    if (typeof values.day === 'number') {
      filled.weekday = formatWeekday(addDays(MONDAY, values.day - 1), locale, 'long')
    }
    if (typeof values.hour === 'number' && typeof values.minute === 'number') {
      filled.time = clock.format(Date.UTC(2026, 0, 5, values.hour, values.minute))
    }
    if (fact.graphic.kind === 'units') filled.perCell = fact.graphic.perCell
    return filled
  }
}

function fill(key: string, value: FunValues[string], unit: WeightUnit): string | number {
  if (typeof value === 'string' || unit === 'kg' || !key.endsWith('Kg')) return value
  return Math.round(displayWeight(value, unit) * 10) / 10
}
