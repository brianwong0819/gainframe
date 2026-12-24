'use client'

import { Button } from '@/ui/button'
import { Pressable } from '@/ui/pressable'

// The ⓘ that opens an exercise's detail (muscle map, cues) wherever the
// exercise is listed: the icon alone, named by `label` for screen readers, or
// with `label` written beside it (`showLabel`) where there is room.
export function ExerciseInfoButton({
  label,
  showLabel = false,
  onClick,
}: {
  label: string
  showLabel?: boolean
  onClick: () => void
}) {
  const icon = (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="size-20 fill-none stroke-current"
      strokeWidth={1.75}
      strokeLinecap="round"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 7.5v.01" />
    </svg>
  )
  return showLabel ? (
    <Button kind="second" size="small" onClick={onClick} className="gap-8 self-start">
      {icon}
      {label}
    </Button>
  ) : (
    <Pressable
      aria-label={label}
      onClick={onClick}
      className="-m-8 shrink-0 rounded-full p-8 text-ink-3"
    >
      {icon}
    </Pressable>
  )
}
