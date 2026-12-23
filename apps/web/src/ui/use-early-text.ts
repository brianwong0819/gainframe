'use client'

import { useCallback } from 'react'

/**
 * A ref for a controlled text field that the static export prerenders. Text
 * typed before React hydrates the field is still in it at that point, but the
 * next render would put the empty state back; this moves the text into the
 * state first (L-102).
 */
export function useEarlyText(setText: (text: string) => void) {
  return useCallback(
    (field: HTMLInputElement | HTMLTextAreaElement | null) => {
      if (field !== null && field.value !== '') setText(field.value)
    },
    [setText],
  )
}
