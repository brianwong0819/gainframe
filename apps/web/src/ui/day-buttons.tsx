'use client'

import { addDays, type LocalDate } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { Chevron } from './chevron'
import { Pressable } from './pressable'

/** The arrows that step a screen to the day before or after; the next day stops at today. */
export function DayButtons({
  date,
  today,
  onChange,
  ground = 'bg-surface',
}: {
  date: LocalDate
  today: LocalDate
  onChange: (date: LocalDate) => void
  /** The circles' colour: `bg-sunk` where they stand on a sheet. */
  ground?: 'bg-surface' | 'bg-sunk'
}) {
  const t = useTranslations('food')
  const dayButton = (days: -1 | 1, label: string, disabled: boolean) => (
    <Pressable
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        onChange(addDays(date, days))
      }}
      className="p-4 text-ink disabled:text-ink-3"
    >
      <span className={`flex size-40 items-center justify-center rounded-full ${ground}`}>
        <Chevron direction={days === -1 ? 'left' : 'right'} />
      </span>
    </Pressable>
  )
  return (
    <div className="-mr-4 flex">
      {dayButton(-1, t('previousDay'), false)}
      {dayButton(1, t('nextDay'), date >= today)}
    </div>
  )
}
