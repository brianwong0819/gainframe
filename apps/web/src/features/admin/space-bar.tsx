/** How full something is, beside a line of text that says the same. */
export function SpaceBar({ percent, short = false }: { percent: number; short?: boolean }) {
  return (
    <div aria-hidden className="h-8 overflow-hidden rounded-full bg-sunk">
      <div
        className={`h-full rounded-full ${short ? 'bg-short' : 'bg-ink'}`}
        style={{ width: `${String(percent)}%` }}
      />
    </div>
  )
}
