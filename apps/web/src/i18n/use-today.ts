import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useEffect, useState } from 'react'

import { deviceTimeZone } from './time-zone'

const currentDate = () => toLocalDate(new Date().toISOString(), deviceTimeZone())

/**
 * The device's date, read again when the app comes back to the foreground: an
 * installed app left open overnight is resumed, not loaded anew.
 */
export function useToday(): LocalDate {
  const [today, setToday] = useState(currentDate)
  useEffect(() => {
    const read = () => {
      if (document.visibilityState === 'visible') setToday(currentDate())
    }
    document.addEventListener('visibilitychange', read)
    return () => {
      document.removeEventListener('visibilitychange', read)
    }
  }, [])
  return today
}
