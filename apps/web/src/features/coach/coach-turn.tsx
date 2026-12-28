'use client'

import { useTranslations } from 'next-intl'

import type { CoachTurn } from '@/db/schema'
import { Button } from '@/ui/button'

// The data tools the coach can read (M6-02, M9-03), as the screen names them; a tool
// the app does not know yet is left out of the line.
const TOOL_LABELS = {
  get_workouts: 'workouts',
  get_exercise_progress: 'exerciseProgress',
  get_plans: 'plans',
  get_nutrition_summary: 'nutrition',
  get_weight_trend: 'weight',
  get_plateaus: 'plateaus',
  get_learned_facts: 'learnedFacts',
} as const

const isKnownTool = (name: string): name is keyof typeof TOOL_LABELS => name in TOOL_LABELS

/**
 * One question and its answer ("Coach" in docs/design/coach.md): the question
 * as a quiet heading, the answer as a plain card with the AI tag and the data
 * it was based on, never a chat bubble. While it streams, a line under it names
 * what the coach is reading, where the data is named afterwards, so the text
 * being read does not move when the answer ends (L-136); a decline shows the app's own line; a failure says why
 * and, where asking again can help, offers it.
 */
export function CoachTurnCard({ turn, onRetry }: { turn: CoachTurn; onRetry: () => void }) {
  const t = useTranslations('coach')
  const reading = turn.reading.filter(isKnownTool).map((name) => t(`tools.${TOOL_LABELS[name]}`))
  const retryable = turn.failure === 'failed' || turn.failure === 'offline'
  return (
    <article className="flex flex-col gap-8">
      <h2 className="text-label text-ink-2">{turn.question}</h2>
      <div
        className="flex flex-col gap-12 rounded-group bg-surface p-16"
        aria-busy={turn.status === 'answering'}
      >
        {(turn.status === 'answering' || turn.status === 'answered') && turn.answer !== '' && (
          // Lines already read stay as they are while the rest arrives.
          <p className="text-body text-wrap whitespace-pre-line text-ink">{turn.answer}</p>
        )}
        {turn.status === 'answering' && (
          <p role="status" className="flex items-center gap-8 text-label text-ink-2">
            <span
              aria-hidden
              className="size-8 animate-breathe rounded-full bg-accent motion-reduce:animate-none"
            />
            {reading.length === 0 ? t('thinking') : t('reading', { what: reading.at(-1) ?? '' })}
          </p>
        )}
        {turn.status === 'answered' && (
          <p className="flex items-baseline justify-between gap-12 text-label text-ink-3">
            <span>{reading.length > 0 && t('basedOn', { what: reading.join(' · ') })}</span>
            <span className="text-accent">{t('aiTag')}</span>
          </p>
        )}
        {turn.status === 'declined' && <p className="text-body text-ink-2">{t('declined')}</p>}
        {turn.status === 'failed' && (
          <div className="flex items-center justify-between gap-12">
            <p className="text-body text-ink-2">{t(`failed.${turn.failure ?? 'failed'}`)}</p>
            {retryable && (
              <Button kind="second" size="small" onClick={onRetry} className="shrink-0">
                {t('retry')}
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  )
}
