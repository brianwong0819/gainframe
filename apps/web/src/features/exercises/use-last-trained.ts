'use client'

import { lastTrained } from '@gainframe/shared'

import { db } from '@/db/client'
import { completedSets } from '@/db/live-rows'
import { useLiveQuery } from '@/db/use-live-query'

const loadLastTrained = async () => lastTrained(await completedSets(db))

// When the user last trained each exercise, by exercise id; undefined while
// loading.
export function useLastTrained(): Map<string, string> | undefined {
  return useLiveQuery(loadLastTrained)
}
