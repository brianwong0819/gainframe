'use client'

import { liveQuery } from 'dexie'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'

import { useSettlePending } from '@/ui/settle-gate'

// Values that follow the database, as Dexie's `liveQuery` returns them.
export interface LiveSource<T> {
  subscribe(observer: { next: (value: T) => void; error: (reason: unknown) => void }): {
    unsubscribe: () => void
  }
}

// The result of a Dexie query, kept current as the rows it read change;
// undefined while loading. A failed read is rethrown during render, so the
// error screen records it. `query` must be stable (module-level or memoised).
export function useLiveQuery<T>(query: () => Promise<T>): T | undefined {
  return useLiveSource(useMemo(() => liveQuery(query), [query]))
}

// The same for a source made of several queries, which must be stable too.
// Inside a `SettleGate` the read counts as pending until its first result.
export function useLiveSource<T>(source: LiveSource<T>): T | undefined {
  const [result, setResult] = useState<{ value: T }>()
  const [failure, setFailure] = useState<Error | null>(null)
  const pending = useSettlePending()
  const loaded = result !== undefined || failure !== null
  useLayoutEffect(() => (pending === null || loaded ? undefined : pending()), [pending, loaded])
  useEffect(() => {
    const subscription = source.subscribe({
      next: (value) => {
        setResult({ value })
      },
      error: (reason: unknown) => {
        setFailure(reason instanceof Error ? reason : new Error(String(reason)))
      },
    })
    return () => {
      subscription.unsubscribe()
    }
  }, [source])
  if (failure !== null) throw failure
  return result?.value
}
