'use client'

import { type LocalDate, localDateSchema, toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { deviceTimeZone } from '@/i18n/time-zone'
import { useIdFromHash } from '@/ui/use-id-from-hash'

import { formatDay } from '../history/dates'

// The earlier day a meal is logged for, from the URL fragment
// (`/food/add#2026-12-20`), or null for today. Undefined on the server render.
// A fragment that is not a past date counts as today.
export function useLogDay(): LocalDate | null | undefined {
  const hash = useIdFromHash()
  if (hash === undefined) return undefined
  const day = localDateSchema.safeParse(hash)
  if (!day.success) return null
  const today = toLocalDate(new Date().toISOString(), deviceTimeZone())
  return day.data < today ? day.data : null
}

// The fragment that carries `day` to the next screen; empty for today.
export const dayHash = (day: LocalDate | null | undefined): string =>
  day === null || day === undefined ? '' : `#${day}`

// The line that tells the user which earlier day this meal is logged for.
export function LogDayNote({ day }: { day: LocalDate | null | undefined }) {
  const t = useTranslations('food')
  const locale = useLocale()
  if (day === null || day === undefined) return null
  return (
    <p className="text-label text-accent" role="status">
      {t('loggingFor', { day: formatDay(day, locale) })}
    </p>
  )
}
