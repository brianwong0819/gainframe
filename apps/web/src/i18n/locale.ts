import { DEFAULT_LOCALE, type Locale, localeSchema } from '@gainframe/shared'

// The languages are defined beside the push subscription that carries them to
// the server (packages/shared/src/schemas/notification.ts).
export { DEFAULT_LOCALE, type Locale, LOCALES, localeSchema } from '@gainframe/shared'

/** The first of the device's preferred languages the app speaks. */
export function detectLocale(languages: readonly string[]): Locale {
  for (const language of languages) {
    const primary = language.toLowerCase().split('-')[0]
    const parsed = localeSchema.safeParse(primary)
    if (parsed.success) return parsed.data
  }
  return DEFAULT_LOCALE
}
