import { useLocale } from 'next-intl'
import { useState } from 'react'

const digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 }

/** Number formats for a circumference ("34.5") and a change of one ("+0.5"). */
export function useCentimetres() {
  const locale = useLocale()
  const [formats] = useState(() => ({
    tenth: new Intl.NumberFormat(locale, digits),
    signed: new Intl.NumberFormat(locale, { ...digits, signDisplay: 'exceptZero' }),
  }))
  return formats
}
