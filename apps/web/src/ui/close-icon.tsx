// The × of a close or dismiss button; the button carries the accessible name.
export function CloseIcon({ className = 'size-20' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className={`${className} fill-none stroke-current`}
      strokeWidth={1.75}
      strokeLinecap="round"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}
