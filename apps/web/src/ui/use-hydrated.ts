'use client'

import { useSyncExternalStore } from 'react'

const noSubscription = () => () => undefined

/**
 * False in the prerendered page and while React hydrates it, true from then
 * on. A component mounted later (a sheet, a page opened by a link) starts true.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
}
