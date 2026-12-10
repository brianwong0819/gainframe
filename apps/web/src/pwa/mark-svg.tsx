import type { ComponentProps } from 'react'

import { bar, letterG, markHeight, markSpan, plates } from './mark'

const ringRadius = (letterG.inner + letterG.outer) / 2
const ringWidth = letterG.outer - letterG.inner
const openAt = (letterG.open * Math.PI) / 180

/** The mark as SVG, coloured by the theme tokens; its width comes from `className` or `style`. */
export function Mark(props: Pick<ComponentProps<'svg'>, 'className' | 'style'>) {
  return (
    <svg
      viewBox={`${String(-markSpan / 2)} ${String(-markHeight / 2)} ${String(markSpan)} ${String(markHeight)}`}
      aria-hidden
      {...props}
    >
      <rect
        className="fill-ink-2"
        x={-bar.length / 2}
        y={-bar.thickness / 2}
        width={bar.length}
        height={bar.thickness}
        rx={bar.thickness / 2}
      />
      {plates.flatMap(({ at, width, height, radius, accent }) =>
        [-at, at].map((x) => (
          <rect
            key={x}
            className={accent ? 'fill-accent' : 'fill-ink-2'}
            x={x - width / 2}
            y={-height / 2}
            width={width}
            height={height}
            rx={radius}
          />
        )),
      )}
      <path
        className="stroke-ink"
        fill="none"
        strokeWidth={ringWidth}
        d={`M ${String(ringRadius * Math.cos(openAt))} ${String(-ringRadius * Math.sin(openAt))} A ${String(ringRadius)} ${String(ringRadius)} 0 1 0 ${String(ringRadius)} 0`}
      />
      <rect
        className="fill-ink"
        x={0}
        y={-ringWidth / 2}
        width={letterG.outer}
        height={ringWidth}
      />
    </svg>
  )
}
