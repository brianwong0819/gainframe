import { type ReactNode, useId } from 'react'

/**
 * A heading on the page with the cards or the list it names, 8 px apart, as are
 * the cards themselves. `aside` stands at the right of the heading.
 * Rules: "Page layout" in docs/design-system.md.
 */
export function Group({
  heading,
  aside,
  children,
}: {
  heading: string
  aside?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-8">
      <div className="flex items-center justify-between gap-12">
        <h2 id={id} className="text-label font-semibold text-ink-2">
          {heading}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}
