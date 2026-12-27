import { usePathname } from 'next/navigation'

/** The path without a trailing slash: CloudFront also serves `/workout/`, the same page. */
export const useTabPath = (): string => usePathname().replace(/(.)\/$/, '$1')
