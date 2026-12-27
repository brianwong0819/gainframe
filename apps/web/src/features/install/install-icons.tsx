import type { ReactNode } from 'react'

// The buttons a user has to find in the browser, drawn as the browser draws
// them, for the steps' text and their picture.

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      className="inline-block size-20 shrink-0 fill-none stroke-current align-text-bottom"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

export const PageMenuIcon = () => (
  <Icon>
    <path d="M5 7.5h14M5 12h14M5 16.5h9" />
  </Icon>
)

export const MoreIcon = ({ upright = false }: { upright?: boolean }) => (
  <Icon>
    <path
      strokeWidth={3}
      d={upright ? 'M12 5.5v0M12 12v0M12 18.5v0' : 'M5.5 12h0M12 12h0M18.5 12h0'}
    />
  </Icon>
)

export const ShareIcon = () => (
  <Icon>
    <path d="M12 14.5v-11M8.5 6.5 12 3l3.5 3.5M8 10H6v10.5h12V10h-2" />
  </Icon>
)

export const AddIcon = () => (
  <Icon>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8.5v7M8.5 12h7" />
  </Icon>
)
