// The admin page's figures as it writes them, and what it concludes from them.
import {
  type AdminAccount,
  adminConfig,
  type AdminOverview,
  daysBetween,
  toLocalDate,
} from '@gainframe/shared'

const MB = 1_000_000

/** "3.2" below ten, "42" from there on. */
export function formatMb(bytes: number, locale: string): string {
  const mb = bytes / MB
  return new Intl.NumberFormat(locale, { maximumFractionDigits: mb < 10 ? 1 : 0 }).format(mb)
}

/** Dollars with cents; a cost below half a cent, which would read as nothing, as "<0.01". */
export function formatCost(microUsd: number, locale: string): string {
  const usd = microUsd / 1_000_000
  const format = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return usd > 0 && usd < 0.005 ? `<${format.format(0.01)}` : format.format(usd)
}

export type Space = 'fine' | 'near' | 'full'

export function spaceOf({ storedBytes, limitMb }: AdminAccount): Space {
  const limit = limitMb * MB
  if (storedBytes >= limit) return 'full'
  return storedBytes >= limit * adminConfig.nearLimitShare ? 'near' : 'fine'
}

/** How much of `whole` is used, 0 to 100. */
export function percentOf(part: number, whole: number): number {
  return whole <= 0 ? 100 : Math.min(100, (part / whole) * 100)
}

/** Days since the account was last used, in the owner's days; null when it never was. */
export function daysSinceUse({ lastSeenAt }: AdminAccount, asOf: string): number | null {
  if (lastSeenAt === null) return null
  const { timeZone } = adminConfig
  return Math.max(0, daysBetween(toLocalDate(lastSeenAt, timeZone), toLocalDate(asOf, timeZone)))
}

export type TrafficVerdict = 'allClear' | 'clear' | 'errors'

/** What to say of the day at `index`: every day went well, this one did, or it had errors. */
export function trafficVerdict(days: AdminOverview['days'], index: number): TrafficVerdict {
  if ((days[index]?.errors ?? 0) > 0) return 'errors'
  return index === days.length - 1 && days.every(({ errors }) => errors === 0)
    ? 'allClear'
    : 'clear'
}
