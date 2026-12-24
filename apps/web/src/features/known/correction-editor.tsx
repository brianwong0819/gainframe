'use client'

import {
  factCorrectionValueSchema,
  type FactCorrectionValue,
  type LocalDate,
  localDateSchema,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'

import { factCorrections } from '@/db/client'
import { formatWeekday } from '@/features/history/dates'
import { Pressable } from '@/ui/pressable'

// A Monday, to name weekdays 1 to 7 by their date.
const MONDAY = localDateSchema.parse('2026-01-05')
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const

export const weekdayDate = (day: number): LocalDate =>
  localDateSchema.parse(
    new Date(Date.parse(`${MONDAY}T12:00:00.000Z`) + (day - 1) * 86_400_000)
      .toISOString()
      .slice(0, 10),
  )

// The value a time field takes, whatever the language.
const clock = (hour: number, minute: number) =>
  `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`

const chipClass =
  'rounded-full border border-line py-8 text-label text-ink-2 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-bg'
const fieldClass = 'num w-full rounded-ctl bg-surface px-12 py-12 text-body text-ink'

/**
 * The correction editor (M9-02): the user's own value for a learned fact, prefilled
 * with what the page shows now, or empty while it is still being learned.
 * Saving stores a synced correction that the page and the features read over
 * the rules.
 */
export function CorrectionEditor({
  initial,
  learning = false,
  onDone,
}: {
  initial: FactCorrectionValue
  // The fact is still being learned, so an editor left empty is no answer,
  // while correcting a known fact to no regular training days is one.
  learning?: boolean
  onDone: () => void
}) {
  const t = useTranslations('known.correct')
  const locale = useLocale()
  const [value, setValue] = useState<FactCorrectionValue>(initial)
  const [kcalText, setKcalText] = useState(
    initial.fact === 'maintenanceEnergy' && initial.kcal > 0 ? String(initial.kcal) : '',
  )
  const empty = learning && value.fact === 'trainingDays' && value.weekdays.length === 0
  const valid = !empty && factCorrectionValueSchema.safeParse(value).success

  let field: ReactNode
  switch (value.fact) {
    case 'trainingDays': {
      const picked = new Set(value.weekdays)
      field = (
        <div role="group" aria-label={t('daysLabel')} className="grid grid-cols-7 gap-4">
          {WEEKDAYS.map((day) => (
            <Pressable
              key={day}
              aria-pressed={picked.has(day)}
              onClick={() => {
                const next = picked.has(day)
                  ? value.weekdays.filter((other) => other !== day)
                  : [...value.weekdays, day]
                setValue({ fact: 'trainingDays', weekdays: next.toSorted((a, b) => a - b) })
              }}
              className={chipClass}
            >
              {formatWeekday(weekdayDate(day), locale, 'narrow')}
            </Pressable>
          ))}
        </div>
      )
      break
    }
    case 'startTime':
      field = (
        <input
          type="time"
          aria-label={t('timeLabel')}
          value={clock(value.hour, value.minute)}
          onChange={(event) => {
            const [hour, minute] = event.target.value.split(':').map(Number)
            if (hour === undefined || minute === undefined) return
            setValue({ fact: 'startTime', hour, minute })
          }}
          className={fieldClass}
        />
      )
      break
    case 'maintenanceEnergy':
      field = (
        <input
          inputMode="numeric"
          enterKeyHint="done"
          aria-label={t('kcalLabel')}
          placeholder={t('kcalPlaceholder')}
          value={kcalText}
          onChange={(event) => {
            const text = event.target.value.replace(/\D/g, '')
            setKcalText(text)
            setValue({ fact: 'maintenanceEnergy', kcal: text === '' ? 0 : Number(text) })
          }}
          className={fieldClass}
        />
      )
      break
  }

  return (
    <div className="flex flex-col gap-12">
      {field}
      <div className="flex gap-8">
        <Pressable
          onClick={onDone}
          className="rounded-full bg-surface px-16 py-8 text-label font-semibold text-ink-2"
        >
          {t('cancel')}
        </Pressable>
        <Pressable
          disabled={!valid}
          onClick={() => {
            void factCorrections.set(value).then(onDone)
          }}
          className="rounded-full bg-accent px-16 py-8 text-label font-semibold text-bg disabled:opacity-40"
        >
          {t('save')}
        </Pressable>
      </div>
    </div>
  )
}
