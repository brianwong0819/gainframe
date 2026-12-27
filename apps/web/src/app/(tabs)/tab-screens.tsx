'use client'

import dynamic from 'next/dynamic'
import { type ComponentType, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { SettleScope } from '@/ui/settle-gate'

import { useTabPath } from './use-tab-path'

// Each in its own chunk, so a page below a tab does not wait for all three.
// Next preloads a page's chunk only when `import()` stands inside `dynamic`.
const screens = new Map<string, ComponentType>([
  ['/', dynamic(() => import('./today-screen').then((file) => file.TodayScreen))],
  ['/workout', dynamic(() => import('./workout-screen').then((file) => file.WorkoutScreen))],
  ['/food', dynamic(() => import('@/features/food/food-screen').then((file) => file.FoodScreen))],
])

/**
 * The screens of the three tabs. A tab switch swaps them in one frame: the
 * screen being left stays in front until every read of the new one has
 * returned, or the new one shows only its title for up to 80 ms on an iPhone
 * (L-138). They stand in the layout because Next removes the old page as soon
 * as the new one opens. This component comes before the page in the layout, so
 * the old screen is pinned before Next scrolls to the top.
 */
export function TabScreens() {
  const path = useTabPath()
  const tab = screens.has(path) ? path : null
  const [shown, setShown] = useState(tab)
  // Nothing is held on the way to or from a page below a tab.
  if (shown !== tab && (shown === null || tab === null)) setShown(tab)

  useEffect(() => {
    // The other tabs' code, so that the first switch does not wait for it.
    void Promise.all([
      import('./today-screen'),
      import('./workout-screen'),
      import('@/features/food/food-screen'),
    ])
  }, [])

  if (tab === null) return null
  const held = shown !== null && shown !== tab ? shown : null
  return (held === null ? [tab] : [held, tab]).map((name) => (
    <TabFrame
      key={name}
      place={name === held ? 'held' : held === null ? 'shown' : 'waiting'}
      onSettled={() => {
        setShown(name)
      }}
      Screen={screens.get(name)}
    />
  ))
}

function TabFrame({
  place,
  onSettled,
  Screen,
}: {
  place: 'shown' | 'held' | 'waiting'
  onSettled: () => void
  Screen: ComponentType | undefined
}) {
  const frame = useRef<HTMLDivElement>(null)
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
