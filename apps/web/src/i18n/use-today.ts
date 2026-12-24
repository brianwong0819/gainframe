import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useEffect, useState } from 'react'

import { deviceTimeZone } from './time-zone'

const currentDate = () => toLocalDate(new Date().toISOString(), deviceTimeZone())

const currentHour = () => {
  const now = new Date()
  return now.getHours() + now.getMinutes() / 60
}

// A clock reading, taken again when the app comes back to the foreground: an
// installed app left open overnight is resumed, not loaded anew.
function useClock<T>(read: () => T): T {
  const [value, setValue] = useState(read)
  useEffect(() => {
    const again = () => {
      if (document.visibilityState === 'visible') setValue(read())
    }
    document.addEventListener('visibilitychange', again)
    return () => {
      document.removeEventListener('visibilitychange', again)
    }
  }, [read])
  return value
}

/** The device's date. Never keep it in `useState`: a lint rule stops that. */
export const useToday = (): LocalDate => useClock(currentDate)

/** The device's time of day in hours, such as 13.5. */
export const useHour = (): number => useClock(currentHour)
