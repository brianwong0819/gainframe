'use client'

import { type ChangeEvent, type KeyboardEvent, useState } from 'react'

// A name edited in place: saved when the field loses focus or Enter is
// pressed; an empty name is put back. The pencil shows that the text can be
// edited, and a tap on it focuses the field. With `wraps`, a long name takes
// further lines instead of being cut.
export function NameField({
  value,
  label,
  onSave,
  className,
  wraps = false,
}: {
  value: string
  label: string
  onSave: (name: string) => void
  className: string
  wraps?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const shown = draft ?? value
  const fieldProps = {
    'aria-label': label,
    value: shown,
    maxLength: 80,
    autoComplete: 'off',
    enterKeyHint: 'done',
    onFocus: () => {
      setDraft(value)
    },
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      // A name is one line, also when it is pasted as several.
      setDraft(event.target.value.replace(/[\r\n]+/g, ' '))
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
      event.preventDefault()
      event.currentTarget.blur()
    },
    onBlur: () => {
      const name = draft?.trim() ?? ''
      if (name !== '' && name !== value) onSave(name)
      setDraft(null)
    },
  } as const
  return (
    <label
      className={`tap-area flex min-w-0 items-center gap-8 rounded-ctl focus-within:bg-sunk ${className}`}
    >
      {wraps ? (
        // The hidden copy of the name gives the field its height.
        <span className="grid min-w-0 flex-1 grid-cols-1">
          <span
            aria-hidden
            className="invisible col-start-1 row-start-1 wrap-anywhere whitespace-pre-wrap"
          >
            {shown}
          </span>
          <textarea
            {...fieldProps}
            rows={1}
            className="col-start-1 row-start-1 w-full resize-none overflow-hidden bg-transparent wrap-anywhere text-ink"
          />
        </span>
      ) : (
        <input {...fieldProps} className="min-w-0 flex-1 bg-transparent text-ink" />
      )}
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="size-16 shrink-0 fill-none stroke-current text-ink-3"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4 20h4L19 9l-4-4L4 16v4z" />
        <path d="M13.5 6.5l4 4" />
      </svg>
    </label>
  )
}
