import type { ReactNode } from 'react'

import { Chevron } from './chevron'

// The pressable itself: rows of one card, divided by hairlines.
export const cardRowClass =
  'flex w-full items-center justify-between gap-12 border-t border-line py-12 text-left first:border-t-0'

// What a row that opens something holds: its title, one line under it and the
// chevron.
export function CardRowContent({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="flex min-w-0 flex-col">
        <span className="text-body font-semibold">{title}</span>
        {children}
      </span>
      <span className="shrink-0 text-ink-3">
        <Chevron direction="right" />
      </span>
    </>
  )
}
