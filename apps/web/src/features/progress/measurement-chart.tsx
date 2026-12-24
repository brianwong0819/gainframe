'use client'

import type { LocalDate, MeasurementPoint } from '@gainframe/shared'
import { LinePath } from '@visx/shape'
import { useCallback } from 'react'

import { niceDomain, Plot, type Scales } from '@/ui/plot'

import { at } from './strength-chart'

const HEIGHT = 160
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * One body site's measurements by date ("Body measurements" in
 * docs/design/progress.md), joined by the line, the latest one filled. `reading`
 * is the index into `points` the hairline is on. Needs two points or more.
 */
export function MeasurementChart({
  points,
  label,
  from,
  to,
  xLabels,
  yFormat,
  reading,
  onRead,
}: {
  points: readonly MeasurementPoint[]
  label: string
  from: LocalDate
  to: LocalDate
  xLabels: readonly [string, string, string]
  yFormat: (value: number) => string
  reading: number | null
  onRead: (index: number | null) => void
}) {
  const start = at(from)
  // A day at least, and up to the last point: a page left open past midnight
  // still has the day before as `to`.
  const last = points.at(-1)?.localDate ?? to
  const end = Math.max(at(to), at(last), start + DAY_MS)
  const values = points.map(({ valueCm }) => valueCm)
  const read = reading === null ? undefined : points[reading]

  // Drawn once per data and size; a drag re-renders only the hairline (L-056).
  const series = useCallback(
    ({ x, y }: Scales) => (
      <>
        <LinePath
          data={[...points]}
          x={({ localDate }) => x(at(localDate))}
          y={({ valueCm }) => y(valueCm)}
          pathLength={1}
          className="chart-draw fill-none stroke-ink"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map(({ localDate, valueCm }, index) => (
          <circle
            key={localDate}
            cx={x(at(localDate))}
            cy={y(valueCm)}
            r={index === points.length - 1 ? 5 : 3.5}
            className={
              index === points.length - 1 ? 'fill-ink stroke-surface' : 'fill-surface stroke-ink-2'
            }
            strokeWidth={index === points.length - 1 ? 2 : 1.5}
          />
        ))}
      </>
    ),
    [points],
  )

  return (
    <Plot
      height={HEIGHT}
      xDomain={[start, end]}
      yDomain={niceDomain(Math.min(...values), Math.max(...values))}
      yFormat={yFormat}
      xLabels={xLabels}
      label={label}
      snaps={points.map(({ localDate }) => at(localDate))}
      reading={reading}
      onRead={onRead}
      dot={read && { value: read.valueCm, className: 'size-16 border-ink' }}
    >
      {series}
    </Plot>
  )
}
