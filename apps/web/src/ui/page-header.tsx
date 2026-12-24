import type { ReactNode } from 'react'

import { BackLink } from './back-link'

/**
 * The top of a page: the way back, the title 8 px under it, and what the page
 * adds in words 4 px under the title. `action` stands at the right of the title.
 * Rules: "Page layout" in docs/design-system.md.
 */
export function PageHeader({
  back,
  title,
  line,
  action,
  children,
}: {
  /** The page above this one; none on a tab, or where the page draws the link itself. */
  back?: { href: string; label: string }
  title: string
  /** One line that explains the page or dates it. */
  line?: ReactNode
  action?: ReactNode
  /** A line with a look of its own, such as the day a meal is logged for. */
  children?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-8">
      {back && <BackLink {...back} />}
      <div className="flex items-center justify-between gap-12">
        <div className="flex min-w-0 flex-col gap-4">
          <h1 className="text-title">{title}</h1>
          {line !== undefined && <p className="text-label text-ink-2">{line}</p>}
          {children}
        </div>
        {action}
      </div>
    </header>
  )
}
