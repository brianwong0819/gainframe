'use client'

import { useEffect, useState } from 'react'

/**
 * False on the first frame, true from the next: a figure shown as
 * `arrived ? value : 0` rolls to its value once when the page opens
 * ("Motion" under "Since day one" in docs/design/journey.md).
 */
export function useArrived(): boolean {
  const [arrived, setArrived] = useState(false)
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setArrived(true)
    })
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [])
  return arrived
}
