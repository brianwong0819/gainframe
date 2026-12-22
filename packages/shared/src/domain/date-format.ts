// Far more than the app's own formats need. The server's keys hold each user's
// time zone, so the kept formats are dropped at this size rather than pile up.
const MAX_KEPT = 100
const made = new Map<string, Intl.DateTimeFormat>()

/**
 * The `Intl.DateTimeFormat` for a locale and options, made once and reused.
 * Making one costs far more than using it, and a page that reads the whole log
 * formats a date or an hour for each of its workouts or rests (L-092).
 */
export function dateFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const key = JSON.stringify([locale, options])
  const kept = made.get(key)
  if (kept !== undefined) return kept
  const format = new Intl.DateTimeFormat(locale, options)
  if (made.size >= MAX_KEPT) made.clear()
  made.set(key, format)
  return format
}
