'use client'

import { Pressable } from './pressable'

// A row of equal segments of which exactly one is picked, for 2 to 4 options:
// a chart's range or measure, a meal type, the language ("Selection controls"
// in docs/design-system.md). Each segment is a 44 px target; the raised
// ground under the picked one slides to the next, as in the tab bar. `optionLang`
// marks an option written in a language other than the page's.
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  optionLabel,
  optionLang,
}: {
  label: string
  options: readonly T[]
  // Null while no option is known to be picked.
  value: T | null
  onChange: (value: T) => void
  optionLabel: (option: T) => string
  optionLang?: (option: T) => string
}) {
  const picked = value === null ? -1 : options.indexOf(value)
  const count = String(options.length)
  return (
    <div role="group" aria-label={label} className="relative flex gap-4 rounded-ctl bg-sunk p-4">
      {picked >= 0 && (
        <span
          aria-hidden
          data-segment-thumb
          className="slide absolute inset-y-4 left-4 rounded-ctl bg-surface"
          style={{
            width: `calc((100% - var(--space-4) * (${count} + 1)) / ${count})`,
            transform: `translateX(calc((100% + var(--space-4)) * ${String(picked)}))`,
          }}
        />
      )}
      {options.map((option) => (
        <Pressable
          key={option}
          lang={optionLang?.(option)}
          aria-pressed={option === value}
          onClick={() => {
            onChange(option)
          }}
          className="fade-colors relative min-w-0 flex-1 rounded-ctl py-12 text-body text-ink-2 aria-pressed:text-ink"
        >
          {optionLabel(option)}
        </Pressable>
      ))}
    </div>
  )
}
