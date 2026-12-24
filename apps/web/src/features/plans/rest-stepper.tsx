import { Button } from '@/ui/button'

import { formatRest, REST_MAX_S } from '../exercises/library'

// A rest length with 15-second steps either side, shared by a plan item's
// sheet and a superset's sheet.
export function RestStepper({
  label,
  restS,
  lessLabel,
  moreLabel,
  onStep,
}: {
  label: string
  restS: number
  lessLabel: string
  moreLabel: string
  onStep: (direction: -1 | 1) => void
}) {
  return (
    <div className="flex items-center justify-between gap-12">
      <span className="text-label text-ink-3">{label}</span>
      <div className="flex items-center gap-8">
        <Button
          kind="second"
          size="small"
          className="num"
          aria-label={lessLabel}
          disabled={restS <= 0}
          onClick={() => {
            onStep(-1)
          }}
        >
          −15s
        </Button>
        <output aria-live="polite" className="num min-w-0 px-8 text-section">
          {formatRest(restS)}
        </output>
        <Button
          kind="second"
          size="small"
          className="num"
          aria-label={moreLabel}
          disabled={restS >= REST_MAX_S}
          onClick={() => {
            onStep(1)
          }}
        >
          +15s
        </Button>
      </div>
    </div>
  )
}
