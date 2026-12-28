import type { ReactNode } from 'react'

/**
 * What a page or a part of it shows before there is anything to show: what will
 * be there, then the button that leads to it, if there is one.
 */
export function EmptyCard({ message, children }: { message: string; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <p className="text-body text-ink-2">{message}</p>
      {children}
    </section>
  )
}
