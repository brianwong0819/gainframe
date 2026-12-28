import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'

import { returnTo, useKeptPlace } from '@/ui/place'
import { SettleScope } from '@/ui/settle-gate'

/**
 * A page below a tab. On the way back to one that was left scrolled, it stays
 * hidden until its reads have returned and it stands at its place again, so its
 * top never shows before the jump. Any other visit shows the page at once.
 */
export function ReturningPage({
  path,
  onReturned,
  children,
}: {
  path: string
  onReturned: () => void
  children: ReactNode
}) {
  const place = useKeptPlace(path)
  const [settled, setSettled] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (place === null || !settled || page.current === null) return
    returnTo(place, page.current)
    onReturned()
  }, [onReturned, place, settled])
  if (place === null) return children
  return (
    <SettleScope
      onSettled={() => {
        setSettled(true)
      }}
    >
      <div ref={page} className={settled ? 'contents' : 'invisible contents'}>
        {children}
      </div>
    </SettleScope>
  )
}
