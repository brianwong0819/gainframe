import type { ReactNode } from 'react'

import { keepTogether, SEPARATOR } from '@/i18n/keep-together'

// `ok` marks progress toward the goal (`--accent`), `attention` a shortfall the
// user can act on (`--short`), `plain` anything else.
export type VerdictTone = 'ok' | 'attention' | 'plain'

const toneClass: Record<VerdictTone, { dot: string; word: string }> = {
  ok: { dot: 'bg-accent', word: 'text-accent' },
  attention: { dot: 'bg-short', word: 'text-short' },
  plain: { dot: 'bg-ink-3', word: 'text-ink' },
}

// The one-line conclusion under a large number ("Verdict line" in
// docs/design-system.md): a dot and a word in the tone's colour, then the
// figures behind it. The words come from rules, never from a model.
export function Verdict({
  tone,
  word,
  children,
  className = '',
}: {
  tone: VerdictTone
  word: string
  children?: ReactNode
  className?: string
}) {
  const { dot, word: wordClass } = toneClass[tone]
  return (
    <p data-verdict className={`flex items-start gap-8 text-label ${className}`}>
      {/* As tall as one line, so the dot stays on the first when the figures wrap. */}
      <span aria-hidden className="flex h-lh shrink-0 items-center">
        <span className={`size-8 rounded-full ${dot}`} />
      </span>
      <span>
        <span className={`font-semibold ${wordClass}`}>{word}</span>
        {children !== undefined && (
          <span className="num text-ink-2">
            {SEPARATOR}
            {typeof children === 'string' ? keepTogether(children) : children}
          </span>
        )}
      </span>
    </p>
  )
}
