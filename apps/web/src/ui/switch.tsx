'use client'

import type { ReactNode } from 'react'

import { Pressable } from './pressable'

// An on/off row: the label and its hint on the left, the track on the right,
// the whole row the tap target. On is the `--accent` track with the knob at
// the end; off, the knob is `--ink-3`, which also shows on the dark track.
export function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  hint?: ReactNode
}) {
  return (
    <Pressable
      role="switch"
      aria-checked={checked}
      onClick={() => {
        onChange(!checked)
      }}
      className="flex items-center justify-between gap-12 py-4 text-left"
    >
      <span className="flex flex-col">
        <span className="text-body text-ink">{label}</span>
        {hint !== undefined && <span className="text-label text-ink-3">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`fade-colors flex h-28 w-40 shrink-0 items-center rounded-full p-4 ${checked ? 'bg-accent' : 'bg-sunk'}`}
      >
        <span className={`slide ${checked ? 'translate-x-12' : ''}`}>
          <span
            className={`fade-colors block size-20 rounded-full ${checked ? 'bg-accent-ink' : 'bg-ink-3'}`}
          />
        </span>
      </span>
    </Pressable>
  )
}
