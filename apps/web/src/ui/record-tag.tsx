import type { ReactNode } from 'react'

// The tag that marks a record, the same on every screen: tinted, so a page of
// records does not fill with solid accent.
export function RecordTag({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 rounded-full bg-accent-wash px-8 text-label font-semibold text-accent">
      {children}
    </span>
  )
}
