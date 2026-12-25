// The prototype's outlined chevron, drawn in the current text colour. On a row
// that opens in place, `open` turns it to point down.
export function Chevron({ direction, open }: { direction: 'left' | 'right'; open?: boolean }) {
  const turn = open === undefined ? '' : open ? 'slide rotate-90' : 'slide'
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`size-16 shrink-0 fill-none stroke-current ${direction === 'left' ? 'rotate-180' : ''} ${turn}`}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  )
}
