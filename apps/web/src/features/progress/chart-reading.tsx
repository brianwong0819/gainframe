import { addDays, daysBetween, type LocalDate } from '@gainframe/shared'
import { useLocale } from 'next-intl'
import { type ReactNode, useMemo, useState } from 'react'

import { formatShortDay } from '@/features/history/dates'
import { RollingNumber } from '@/ui/rolling-number'

/**
 * The point under the finger on a chart, by its index; null when none is read.
 * `shown` names what the chart shows: another measure or range ends the reading.
 */
export function useReading(shown: string) {
  const [reading, setReading] = useState<number | null>(null)
  const [was, setWas] = useState(shown)
  if (shown !== was) {
    setWas(shown)
    setReading(null)
  }
  return [reading, setReading] as const
}

/** The days under a chart: its first, its middle one and today. */
export function useAxisDays(from: LocalDate, today: LocalDate, todayLabel: string) {
  const locale = useLocale()
  return useMemo(
    () =>
      [
        formatShortDay(from, locale),
        formatShortDay(addDays(from, Math.round(daysBetween(from, today) / 2)), locale),
        todayLabel,
      ] as const,
    [from, today, locale, todayLabel],
  )
}

/** The head of a chart's card: what the number is, the number, and a line on it. */
export function ReadingHeader({
  label,
  value,
  unit,
  rolls,
  children,
}: {
  label: string
  value: string
  unit: string
  // False while the chart is read, where the number follows the finger.
  rolls: boolean
  children: ReactNode
}) {
  return (
    <>
      <h2 className="text-label text-ink-2">{label}</h2>
      <p className="flex items-baseline gap-4 pt-4">
        <span className="num text-title">{rolls ? <RollingNumber value={value} /> : value}</span>
        <span className="text-label text-ink-2">{unit}</span>
      </p>
      {children}
    </>
  )
}
