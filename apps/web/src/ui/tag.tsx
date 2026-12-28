import type { ReactNode } from 'react'

const toneClass = {
  accent: 'bg-accent-wash text-accent',
  short: 'bg-short-wash text-short',
  plain: 'bg-sunk text-ink-2',
} as const

const shape = 'rounded-full px-8'

/** The one look of a tag: a word or a figure on a tint, never on a solid colour. */
export function Tag({
  tone = 'accent',
  children,
}: {
  tone?: keyof typeof toneClass
  children: ReactNode
}) {
  return (
    <span
      className={`num max-w-full shrink-0 ${shape} text-label font-semibold ${toneClass[tone]}`}
    >
      {children}
    </span>
  )
}
