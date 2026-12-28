'use client'

import dynamic from 'next/dynamic'
import {
  type ComponentType,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

import { keptPlace, returnTo, useKeptPlace } from '@/ui/place'
import { SettleScope } from '@/ui/settle-gate'

import { PageBelow } from './page-below'
import { useTabPath } from './use-tab-path'

// Each in its own chunk, so a page below a tab does not wait for all three.
// Next preloads a page's chunk only when `import()` stands inside `dynamic`.
const screens = new Map<string, ComponentType>([
  ['/', dynamic(() => import('./today-screen').then((file) => file.TodayScreen))],
  ['/workout', dynamic(() => import('./workout-screen').then((file) => file.WorkoutScreen))],
  ['/food', dynamic(() => import('@/features/food/food-screen').then((file) => file.FoodScreen))],
])

/**
 * The screens of the three tabs, and `children`, a page below one. A tab opens
 * in one frame: what is being left, another tab's screen or a page below
 * (`PageBelow`), stays in front until every read of the new screen has
 * returned, or the new one shows only its title for up to 80 ms on an iPhone
 * (L-141). The screens stand in the layout because Next removes the old page
 * as soon as the new one opens. They come before the page, so the old screen is
 * pinned before Next scrolls to the top.
 */
export function TabScreens({ children }: { children: ReactNode }) {
  const path = useTabPath()
  const tab = screens.has(path) ? path : null
  const [shown, setShown] = useState(tab)
  // A page below a tab opens at once.
  if (tab === null && shown !== null) setShown(null)

  useEffect(() => {
    // The other tabs' code, so that the first switch does not wait for it.
    void Promise.all([
      import('./today-screen'),
      import('./workout-screen'),
      import('@/features/food/food-screen'),
    ])
  }, [])

  const held = shown === tab ? null : shown
  const names = [held, tab].filter((name) => name !== null)
  return (
    <>
      {names.map((name) => (
        <TabFrame
          key={name}
          path={name}
          place={name === held ? 'held' : shown === tab ? 'shown' : 'waiting'}
          onSettled={() => {
            setShown(name)
          }}
          Screen={screens.get(name)}
        />
      ))}
      <PageBelow
        path={path}
        tab={tab}
        tabShown={shown === tab}
        onNotHeld={() => {
          // One that returns to its place stays hidden until it stands there.
          if (tab !== null && keptPlace(tab) === null) setShown(tab)
        }}
      >
        {children}
      </PageBelow>
    </>
  )
}

function TabFrame({
  path,
  place,
  onSettled,
  Screen,
}: {
  path: string
  place: 'shown' | 'held' | 'waiting'
  onSettled: () => void
  Screen: ComponentType | undefined
}) {
  const frame = useRef<HTMLDivElement>(null)
  const returning = useRef(useKeptPlace(path))
  // Once, as the tab comes to the front with its cards.
  useLayoutEffect(() => {
    if (place !== 'shown' || frame.current === null || returning.current === null) return
    returnTo(returning.current, frame.current)
    returning.current = null
  }, [place])
  // Pinned where it stands on the screen, whatever the page does under it.
  useLayoutEffect(() => {
    const element = frame.current
    if (place !== 'held' || element === null) return undefined
    const { top, left, width } = element.getBoundingClientRect()
    Object.assign(element.style, {
      position: 'fixed',
      top: `${String(top)}px`,
      left: `${String(left)}px`,
      width: `${String(width)}px`,
    })
    // Back in its place when the user returns before the other tab was ready.
    return () => {
      element.removeAttribute('style')
    }
  }, [place])
  return (
    <div
      ref={frame}
      data-tab-screen={place}
      inert={place === 'held'}
      className={place === 'waiting' ? 'invisible' : undefined}
    >
      <SettleScope onSettled={onSettled}>{Screen && <Screen />}</SettleScope>
    </div>
  )
}
