'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { formatShortDay } from '@/features/history/dates'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'

import { useMilestoneText } from './milestone-text'
import type { JourneyView } from './use-journey'

// The reached milestones listed before "all milestones" opens the rest.
const LISTED = 6

/**
 * The milestones ("Since day one" in docs/design/journey.md): the next one
 * with what is left and a bar of its progress, then the reached ones as a
 * timeline, newest first.
 */
export function MilestoneList({ view }: { view: JourneyView }) {
  const t = useTranslations('journey.milestones')
  const locale = useLocale()
  const text = useMilestoneText(view)
  const [expanded, setExpanded] = useState(false)
  const { next, reached } = view.milestones
  const shown = expanded ? reached : reached.slice(0, LISTED)

  return (
    <section className="flex flex-col gap-8">
      <h2 className="px-4 text-label font-semibold text-ink-2">{t('heading')}</h2>
      {next !== null && (
        <div className="flex flex-col gap-8 rounded-group bg-surface p-16">
          <h3 className="text-label text-ink-2">{t('next')}</h3>
          <p className="flex items-baseline justify-between gap-12">
            <span className="text-body font-semibold">{text.goal(next.goal)}</span>
            <span className="num shrink-0 text-label text-ink-2">{text.remaining(next)}</span>
          </p>
          <div className="h-4 overflow-hidden rounded-full bg-sunk">
            <div
              className="h-4 origin-left rounded-full bg-accent"
              style={{ transform: `scaleX(${String(Math.min(1, Math.max(0, next.progress)))})` }}
            />
          </div>
        </div>
      )}
      <ol className="flex flex-col rounded-group bg-surface px-16 py-4">
        {shown.map((milestone, index) => (
          <li
            key={`${milestone.kind}-${milestone.localDate}-${String(index)}`}
            className="flex gap-12"
          >
            <span className="flex w-12 shrink-0 flex-col items-center pt-16" aria-hidden>
              <span
                className={`size-12 shrink-0 rounded-full border-2 ${
                  index === 0 ? 'border-accent bg-accent' : 'border-ink-3 bg-surface'
                }`}
              />
              {index < shown.length - 1 && <span className="mt-4 w-px flex-1 bg-line" />}
            </span>
            <span className="flex flex-1 flex-col py-12">
              <span className="text-body">{text.goal(milestone)}</span>
              <span className="text-label text-ink-2">
                {formatShortDay(milestone.localDate, locale)}
              </span>
            </span>
          </li>
        ))}
        {reached.length > LISTED && !expanded && (
          <li className="border-t border-line">
            <Pressable
              onClick={() => {
                setExpanded(true)
              }}
              className="flex w-full items-center justify-between gap-12 py-12 text-left text-body font-medium text-ink-2"
            >
              {t('showAll', { count: reached.length })}
              <Chevron direction="right" />
            </Pressable>
          </li>
        )}
      </ol>
    </section>
  )
}
