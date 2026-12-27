'use client'

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react'

import { createSettleCounter } from './settle-counter'

// The longest a screen stays hidden waiting for its reads, so a read that never
// returns cannot leave it blank.
const SETTLE_MAX_MS = 1000

type Pending = () => () => void

interface Scope {
  pending: Pending
  /** The scope stopped waiting for its reads: what it held back shows what it has. */
  timedOut: boolean
}

const SettleContext = createContext<Scope | null>(null)

/** The gate's `pending`, or null outside a gate; `useLiveQuery` reports through it. */
export function useSettlePending(): Pending | null {
  return useContext(SettleContext)?.pending ?? null
}

/**
 * Calls `onSettled` once every Dexie read inside has returned once, or after
 * `SETTLE_MAX_MS`. `ready` adds a read made above the scope.
 */
export function SettleScope({
  ready = true,
  onSettled,
  children,
}: {
  ready?: boolean
  onSettled: () => void
  children: ReactNode
}) {
  // The first `onSettled` is kept: it is called once, for this mount.
  const [counter] = useState(() => createSettleCounter(onSettled))
  const [timedOut, setTimedOut] = useState(false)

  // Effects run in order and after the children's, which have registered by now.
  useLayoutEffect(() => (ready ? undefined : counter.pending()), [counter, ready])
  useLayoutEffect(() => counter.attach(), [counter])
  useEffect(() => {
    const timer = setTimeout(() => {
      if (counter.giveUp()) setTimedOut(true)
    }, SETTLE_MAX_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [counter])

  const scope = useMemo(() => ({ pending: counter.pending, timedOut }), [counter, timedOut])
  return <SettleContext value={scope}>{children}</SettleContext>
}

/**
 * Keeps a screen's cards hidden until every Dexie read inside them has returned
 * once, then shows them together, so cards that load one by one do not push
 * each other down ("no layout shift" in docs/design-system.md, measured by
 * `e2e/layout-shift.spec.ts`). `ready` adds a read made above the gate. The
 * wrapper is `display: contents`, so the children stay items of the screen's
 * own layout; `visibility` is inherited, so they are hidden but keep their size.
 * A gate that has not settled is itself pending in the scope around it, and opens
 * with it when that one stops waiting, or the scope would show a screen without
 * its cards until the gate's own time is up (L-144).
 */
export function SettleGate({ ready = true, children }: { ready?: boolean; children: ReactNode }) {
  const [settled, setSettled] = useState(false)
  const around = useContext(SettleContext)
  const pending = around?.pending
  // A gate that mounts after that, as Today's do once the sample is loaded, waits as usual.
  const [mountedLate] = useState(around?.timedOut === true)
  const open = settled || (around?.timedOut === true && !mountedLate)
  useLayoutEffect(() => (settled ? undefined : pending?.()), [pending, settled])
  return (
    <SettleScope
      ready={ready}
      onSettled={() => {
        setSettled(true)
      }}
    >
      <div className={open ? 'contents' : 'invisible contents'} data-settled={open}>
        {children}
      </div>
    </SettleScope>
  )
}
