'use client'

import type { Ref } from 'react'

// The field that filters a list as the user types. `ground` is its background:
// it stands out from the page, a sheet or a full-height picker.
export function SearchField({
  value,
  onChange,
  label,
  placeholder = label,
  ground,
  ref,
}: {
  value: string
  onChange: (text: string) => void
  label: string
  placeholder?: string
  ground: 'bg-surface' | 'bg-sunk' | 'bg-bg'
  ref?: Ref<HTMLInputElement>
}) {
  return (
    <input
      ref={ref}
      type="search"
      value={value}
      enterKeyHint="search"
      autoComplete="off"
      aria-label={label}
      placeholder={placeholder}
      onChange={(event) => {
        onChange(event.target.value)
      }}
      className={`w-full rounded-ctl px-16 py-12 text-input text-ink placeholder:text-ink-3 ${ground}`}
    />
  )
}
