'use client'

import { domainConfig, type GridDay, type Journey, type LocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { TARGETS_HREF } from '@/features/food/targets-link'
import { formatWeekday } from '@/features/history/dates'
import { PressableLink } from '@/ui/pressable'
import { SegmentedControl } from '@/ui/segmented-control'

const modes = ['trained', 'protein'] as const
type Mode = (typeof modes)[number]

const monthOf = (week: { monday: LocalDate } | undefined) => week?.monday.slice(0, 7)

const lit = (day: GridDay, mode: Mode) => (mode === 'trained' ? day.trained : day.protein === 'met')

// Scrolls a grid wider than its card to the latest week.
const toEnd = (element: HTMLDivElement | null) => {
  if (element !== null) element.scrollLeft = element.scrollWidth
}

/**
 * The consistency grid since day one ("Since day one" in
 * docs/design/journey.md): one column per week, Monday at the top, a cell per
 * day lit when the user trained or met protein, with the weekly streak or the
 * protein days above it. A history wider than the card scrolls sideways and
 * opens on the latest week.
 */
export function ConsistencyGrid({ journey, today }: { journey: Journey; today: LocalDate }) {
  const t = useTranslations('journey.consistency')
  const locale = useLocale()
  const [mode, setMode] = useState<Mode>('trained')
  const { grid, protein } = journey
  const shown: Mode = protein === null ? 'trained' : mode
  const days = grid.flatMap((week) => week.days).filter(({ inSpan }) => inSpan)
  const litDays = days.filter((day) => lit(day, shown)).length
  const firstWeek = grid[0]?.days ?? []
  const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })

  return (
    <section className="flex flex-col gap-16 rounded-group bg-surface p-16">
      <h2 className="sr-only">{t('heading')}</h2>
      {shown === 'trained' ? (
        <Figure
          value={journey.streakWeeks}
          unit={t('weeksUnit', { count: journey.streakWeeks })}
          lines={[
            t('streak', { count: domainConfig.journey.streakWorkouts }),
            t('workouts', { count: journey.workouts }),
          ]}
        />
      ) : (
        <Figure
          value={protein?.metDays ?? 0}
          unit={t('daysUnit', { count: protein?.metDays ?? 0 })}
          lines={[t('proteinMet'), t('proteinLogged', { count: protein?.loggedDays ?? 0 })]}
        />
      )}
      {protein !== null && (
        <SegmentedControl
          label={t('show')}
          options={modes}
          value={shown}
          onChange={setMode}
          optionLabel={(option) => t(option)}
        />
      )}
      <div className="flex gap-4">
        <div className="flex shrink-0 flex-col gap-4" aria-hidden>
          {firstWeek.map(({ localDate }, index) => (
            <span
              key={localDate}
              className="flex h-16 items-center justify-center text-caption text-ink-3"
            >
              {index % 2 === 0 ? formatWeekday(localDate, locale, 'narrow') : ''}
            </span>
          ))}
          <span className="h-16" />
        </div>
        <div ref={toEnd} className="min-w-0 overflow-x-auto">
          <div
            role="img"
            aria-label={
              shown === 'trained'
                ? t('trainedLabel', { weeks: grid.length, days: litDays })
                : t('proteinLabel', { days: litDays })
            }
            className="flex w-max gap-4 pr-28"
          >
            {grid.map((week, index) => {
              // A month is named under its first week. When the first month has
              // one week only, the next month's name needs the room.
              const starts =
                index === 0
                  ? grid[1] === undefined || monthOf(week) === monthOf(grid[1])
                  : monthOf(week) !== monthOf(grid[index - 1])
              return (
                <div key={week.monday} className="flex flex-col gap-4">
                  {week.days.map((day) => (
                    <span
                      key={day.localDate}
                      className={`size-16 rounded-[calc(var(--radius-ctl)/3)] ${
                        !day.inSpan ? 'invisible' : lit(day, shown) ? 'bg-accent' : 'bg-sunk'
                      } ${day.localDate === today ? 'ring-[1.5px] ring-ink ring-inset' : ''}`}
                    />
                  ))}
                  <span className="relative h-16" aria-hidden>
                    {starts && (
                      <span className="absolute top-0 left-0 text-caption whitespace-nowrap text-ink-3">
                        {month.format(new Date(`${week.monday}T00:00:00Z`))}
                      </span>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      {protein === null && (
        <div className="flex items-center justify-between gap-12 border-t border-line pt-12">
          <p className="text-label text-ink-2">{t('noTarget')}</p>
          <PressableLink
            href={TARGETS_HREF}
            className="shrink-0 rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink"
          >
            {t('setTarget')}
          </PressableLink>
        </div>
      )}
    </section>
  )
}

function Figure({ value, unit, lines }: { value: number; unit: string; lines: readonly string[] }) {
  return (
    <div className="flex items-end justify-between gap-12">
      <p className="flex items-baseline gap-4">
        <span className="num text-title">{value}</span>
        <span className="text-label text-ink-2">{unit}</span>
      </p>
      <p className="flex flex-col items-end text-right text-label text-ink-2">
        {lines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
    </div>
  )
}
