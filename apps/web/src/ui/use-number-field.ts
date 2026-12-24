import { type ChangeEvent, type FocusEvent, type KeyboardEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

interface NumberFieldOptions {
  /** What the field shows while it is not being edited. */
  value: string
  /** The value as typed text once the field is focused. */
  editValue: string
  /** Typed text, sent when the field loses focus or Enter is pressed. */
  onEnter: (text: string) => void
}

/**
 * Props of a text field for a number that typing replaces: focusing it selects
 * all of its text. WebKit then puts the caret where the finger was, which
 * dropped that selection and mixed typed digits into the old number
 * (https://bugs.webkit.org/show_bug.cgi?id=22691). It does so even after the
 * click event, so the tap that focuses the field selects again in the task
 * after its click. A second tap places the caret.
 */
export function useNumberField({ value, editValue, onEnter }: NumberFieldOptions) {
  const [draft, setDraft] = useState<string | null>(null)
  const focusingTap = useRef(false)
  return {
    value: draft ?? value,
    onPointerDown: (event: { currentTarget: HTMLInputElement }) => {
      focusingTap.current = document.activeElement !== event.currentTarget
    },
    onFocus: (event: FocusEvent<HTMLInputElement>) => {
      // Render the edit value before selecting it: when it differs from the
      // shown value ("130" for "1:30", "" for bodyweight), a later render
      // would replace the text and drop the selection.
      const field = event.currentTarget
      flushSync(() => {
        setDraft(editValue)
      })
      field.select()
    },
    onClick: ({ currentTarget: field }: { currentTarget: HTMLInputElement }) => {
      if (!focusingTap.current) return
      focusingTap.current = false
      setTimeout(() => {
        // Not over a digit typed in the meantime.
        if (document.activeElement === field && field.value === editValue) field.select()
      })
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      setDraft(event.target.value)
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') event.currentTarget.blur()
    },
    onBlur: () => {
      if (draft !== null && draft !== editValue) onEnter(draft)
      setDraft(null)
    },
  }
}
