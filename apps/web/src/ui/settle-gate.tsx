'use client'

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from 'react'

import { createSettleCounter } from './settle-counter'

// The longest a screen stays hidden waiting for its reads, so a read that never
// returns cannot leave it blank.
const SETTLE_MAX_MS = 1000

type Pending = () => () => void

const SettleContext = createContext<Pending | null>(null)

/** The gate's `pending`, or null outside a gate; `useLiveQuery` reports through it. */
export function useSettlePending(): Pending | null {
  return useContext(SettleContext)
}

/**
 * Keeps a screen's cards hidden until every Dexie read inside them has returned
 * once, then shows them together, so cards that load one by one do not push
 * each other down ("no layout shift" in docs/design-system.md, measured by
 * `e2e/layout-shift.spec.ts`). `ready` adds a read made above the gate. The
 * wrapper is `display: contents`, so the children stay items of the screen's
 * own layout; `visibility` is inherited, so they are hidden but keep their size.
 */
export function SettleGate({ ready = true, children }: { ready?: boolean; children: ReactNode }) {
  const [settled, setSettled] = useState(false)
  const [counter] = useState(() =>
    createSettleCounter(() => {
      setSettled(true)
    }),
  )

  // Effects run in order and after the children's, which have registered by now.
  useLayoutEffect(() => (ready ? undefined : counter.pending()), [counter, ready])
  useLayoutEffect(() => {
    counter.settleIfIdle()
  }, [counter])
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(true)
    }, SETTLE_MAX_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [])

  return (
    <SettleContext value={counter.pending}>
      <div className={settled ? 'contents' : 'invisible contents'} data-settled={settled}>
        {children}
      </div>
    </SettleContext>
  )
}
