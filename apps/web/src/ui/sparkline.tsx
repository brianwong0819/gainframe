import { scaleLinear } from '@visx/scale'
import { LinePath } from '@visx/shape'

const WIDTH = 72
const HEIGHT = 28
const PAD = 4

/**
 * The small trend line beside a list row's figure: the points by date with the
 * latest one marked. Hidden from assistive technology, since the row states
 * the figures. `points` are in date order, `x` in milliseconds, at least two.
 */
export function Sparkline({
  points,
  dotClassName,
}: {
  points: readonly { x: number; y: number }[]
  dotClassName: string
}) {
  const first = points[0]
  const latest = points.at(-1)
  if (first === undefined || latest === undefined) return null
  const values = points.map((point) => point.y)
  const lowest = Math.min(...values)
  const x = scaleLinear<number>({
    domain: [first.x, Math.max(latest.x, first.x + 1)],
    range: [PAD, WIDTH - PAD],
  })
  const y = scaleLinear<number>({
    domain: [lowest, Math.max(...values, lowest + 1)],
    range: [HEIGHT - PAD, PAD],
  })
  return (
    <svg width={WIDTH} height={HEIGHT} aria-hidden className="shrink-0">
      <LinePath
        data={[...points]}
        x={(point) => x(point.x)}
        y={(point) => y(point.y)}
        className="fill-none stroke-ink-2"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx={x(latest.x)}
        cy={y(latest.y)}
        r={3.5}
        className={`stroke-surface ${dotClassName}`}
        strokeWidth={1.5}
      />
    </svg>
  )
}
