import type { ReactNode } from 'react'

// A page's cards in two columns on a wide screen ("Wide layout" in
// docs/design/device.md); the page's `<main>` takes `wide-page`. On a phone the
// columns drop out of the layout and the cards stack in order: `start` first,
// then `end`.
export function WideColumns({ start, end }: { start: ReactNode; end: ReactNode }) {
  return (
    <div className="wide-columns">
      <div className="wide-column">{start}</div>
      <div className="wide-column">{end}</div>
    </div>
  )
}
