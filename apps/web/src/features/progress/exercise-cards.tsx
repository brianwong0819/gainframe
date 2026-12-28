import type { LocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { formatShortDay } from '@/features/history/dates'
import { ButtonLink } from '@/ui/button'
import { Tag } from '@/ui/tag'

// The cards that the page of a lifted exercise and that of a timed one share.

const RECENT_LISTED = 5

/** In place of the chart, for an exercise without a finished workout. */
export function NoWorkoutsCard() {
  const t = useTranslations('progress.strength')
  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <p className="text-body text-ink-2">{t('none')}</p>
      <ButtonLink kind="second" href="/workout">
        {t('start')}
      </ButtonLink>
    </section>
  )
}

export interface Best {
  label: string
  value: string
  unit: string
  // A line under the label, such as the load of the most reps; empty for none.
  detail: string
}

/** The bests over all workouts, side by side. */
export function BestsCard({ items }: { items: readonly Best[] }) {
  return (
    <section className="rounded-group bg-surface p-16">
      <dl className="grid grid-cols-3 gap-12">
        {items.map((item) => (
          <div key={item.label} className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="text-label text-ink-2">
              {item.label}
              {item.detail !== '' && <span className="num block">{item.detail}</span>}
            </dt>
            <dd>
              <span className="flex items-baseline gap-4 whitespace-nowrap">
                <span className="num text-section">{item.value}</span>
                <span className="text-label text-ink-2">{item.unit}</span>
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/**
 * The latest workouts as a list, newest first: the date, a record tag, a
 * figure in grey and the value by the measure, so nothing is readable only by
 * touching the chart.
 */
export function RecentCard<
  Point extends { workoutId: string; localDate: LocalDate; record: boolean },
>({
  title,
  measureLabel,
  points,
  detail,
  value,
}: {
  title: string
  measureLabel: string
  points: readonly Point[]
  detail: (point: Point) => string
  // Null where the detail already says it.
  value: ((point: Point) => string) | null
}) {
  const t = useTranslations('progress.strength')
  const locale = useLocale()
  return (
    <section className="rounded-group bg-surface px-16 pt-16 pb-4">
      <div className="flex justify-between gap-12 pb-8 text-label text-ink-2">
        <h2>{title}</h2>
        <span>{measureLabel}</span>
      </div>
      <ul>
        {points
          .slice(-RECENT_LISTED)
          .toReversed()
          .map((point) => (
            <li
              key={point.workoutId}
              className="flex items-center justify-between gap-12 border-t border-line py-12"
            >
              <span className="flex items-center gap-8 text-body">
                {formatShortDay(point.localDate, locale)}
                {point.record && <Tag>{t('record')}</Tag>}
              </span>
              <span className="flex items-baseline gap-16">
                <span className="num text-label text-ink-2">{detail(point)}</span>
                {value !== null && (
                  <span className="num min-w-40 text-right text-body font-semibold">
                    {value(point)}
                  </span>
                )}
              </span>
            </li>
          ))}
      </ul>
    </section>
  )
}
