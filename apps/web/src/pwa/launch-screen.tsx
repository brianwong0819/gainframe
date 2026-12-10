'use client'

import { useAnimate } from 'motion/react'
import { useEffect, useState } from 'react'

import { dissolve, soft } from '@/ui/motion'

import { splashMarkShare } from './mark'
import { Mark } from './mark-svg'

/**
 * Continues the iOS splash screen into the app: the static HTML opens on the
 * same mark at the same size, holds, lifts (`soft`) and fades away once the
 * page is interactive. Shown only when launched from the home screen
 * (globals.css hides it in a browser tab).
 */
export function LaunchScreen() {
  const [scope, animate] = useAnimate<HTMLDivElement>()
  const [done, setDone] = useState(false)

  useEffect(() => {
    // In a browser tab globals.css keeps it hidden, so there is nothing to play.
    if (!window.matchMedia('(display-mode: standalone)').matches) return
    const play = async () => {
      // Hold on the splash frame, lift the bar like a rep, then hand over to the page.
      await animate('svg', { y: -24 }, { ...soft, delay: 0.35 })
      // A spring fades fastest at the start, which reads as a cut; the
      // symmetric `dissolve` eases in and out while the mark grows slightly.
      await Promise.all([
        animate('svg', { scale: 1.06 }, dissolve),
        animate(scope.current, { opacity: 0 }, dissolve),
      ])
      setDone(true)
    }
    void play()
  }, [animate, scope])

  if (done) return null
  return (
    <div ref={scope} className="launch-screen" aria-hidden>
      <Mark style={{ width: `${String(splashMarkShare * 100)}vw` }} />
    </div>
  )
}
