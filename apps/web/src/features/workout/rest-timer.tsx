'use client'

import {
  formatClock,
  domainConfig,
  type RestState,
  restState,
  type Workout,
  type WorkoutSet,
} from '@gainframe/shared'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState } from 'react'

import { workoutSession } from '@/db/client'
import { Button } from '@/ui/button'
import { fade, instant, pop, reducedFade, soft } from '@/ui/motion'
import { Pressable } from '@/ui/pressable'

import { playRestCue } from './rest-cue'

// How often the countdown redraws, and how the end-of-rest cue repeats when the
// rest ends on screen. A rest that ended while the app was hidden plays the cue
// once on return instead (ADR-0005, layer 2).
const TICK_MS = 250
const CUE_EVERY_MS = 2500
const CUE_REPEATS = 24
// A rest first seen already over by more than this ended while the app was hidden.
const SEEN_LATE_MS = 2000

export interface RestView {
  state: RestState
  // The rest ended while the app was hidden or closed, so no cue played on time.
  endedAway: boolean
}

const clock = (ms: number) => formatClock(Math.round(ms / 1000))

// The workout's rest, recomputed from its stored end on every tick and on each
// return to the page; null when no rest is running. Plays the cue when the
// rest ends, until `endRest` clears it.
export function useRest(workout: Workout): RestView | null {
  const { restStartedAt, restEndsAt } = workout
  const [now, setNow] = useState(() => Date.now())
  // The end of a rest the app was away for: hidden while it ran, or already
  // over when the screen opened (iOS ended the app).
  const [away, setAway] = useState(() =>
    restEndsAt !== null && Date.parse(restEndsAt) < Date.now() - SEEN_LATE_MS ? restEndsAt : null,
  )
  const cued = useRef<string | null>(null)

  useEffect(() => {
    if (restEndsAt === null) return
    const tick = () => {
      setNow(Date.now())
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && Date.now() < Date.parse(restEndsAt)) {
        setAway(restEndsAt)
      }
      tick()
    }
    const timer = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [restEndsAt])

  const state =
    restStartedAt === null || restEndsAt === null
      ? null
      : // A new rest can render before the next tick: never count from before it began.
        restState({ restStartedAt, restEndsAt }, Math.max(now, Date.parse(restStartedAt)))
  const over = state?.phase === 'over'

  useEffect(() => {
    if (!over || restEndsAt === null || cued.current === restEndsAt) return
    if (document.visibilityState !== 'visible') return
    cued.current = restEndsAt
    playRestCue()
    if (Date.now() - Date.parse(restEndsAt) > SEEN_LATE_MS) return
    let repeats = 1
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') playRestCue()
      repeats += 1
      if (repeats >= CUE_REPEATS) clearInterval(timer)
    }, CUE_EVERY_MS)
    return () => {
      clearInterval(timer)
    }
  }, [over, restEndsAt])

  return state && { state, endedAway: over && away === restEndsAt }
}

function endRest(workout: Workout) {
  void workoutSession.endRest(workout.id)
}

// The progress ring of the prototype: it empties as the rest runs out.
function Ring({ state, size }: { state: RestState; size: 'large' | 'small' }) {
  const reduced = useReducedMotion() ?? false
  const left = state.phase === 'running' ? state.remainingMs / state.totalMs : 0
  const stroke = size === 'large' ? 4 : 10
  return (
    <svg viewBox="0 0 100 100" aria-hidden className="size-full -rotate-90 fill-none">
      <circle cx="50" cy="50" r={50 - stroke} strokeWidth={stroke} className="stroke-sunk" />
      <motion.circle
        cx="50"
        cy="50"
        r={50 - stroke}
        strokeWidth={stroke}
        strokeLinecap="round"
        className="stroke-accent"
        initial={false}
        animate={{ pathLength: left, opacity: left > 0 ? 1 : 0 }}
        transition={reduced ? reducedFade : { pathLength: soft, opacity: fade }}
      />
    </svg>
  )
}

// The set that follows the rest, so the next weight is known before the rest ends.
export interface NextSet {
  set: WorkoutSet
  name: string
  // "Set 2/3" or "Warm-up 1/3".
  place: string
  // The set as the complete button reads it ("60 kg × 8", "+10 kg × 0:45").
  text: string
}

// The rest sheet's content: the ring with the time left, the set that comes
// next, ±15 s, and "start the next set", which ends the rest. Once over, it
// shows how long ago it ended.
export function RestPanel({
  workout,
  rest,
  next,
}: {
  workout: Workout
  rest: RestView
  next: NextSet | null
}) {
  const t = useTranslations('workout')
  const { state } = rest
  const step = domainConfig.rest.stepS
  const adjust = (deltaS: number) => {
    void workoutSession.adjustRest(workout.id, deltaS)
  }
  return (
    <div className="flex flex-col items-center gap-20">
      {/* The height caps it too, so a phone held sideways shows all of the sheet. */}
      <div className="relative aspect-square w-[min(60%,30svh)]">
        <Ring state={state} size="large" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
          <span className="num text-display [@media(max-height:31rem)]:text-title" role="timer">
            {state.phase === 'running' ? clock(state.remainingMs) : clock(state.overdueMs)}
          </span>
          <span className={`text-label ${state.phase === 'over' ? 'text-accent' : 'text-ink-2'}`}>
            {state.phase === 'running' ? t('restLeft') : t('restOver')}
          </span>
        </div>
      </div>
      {rest.endedAway && <p className="text-center text-label text-ink-2">{t('restAwayHint')}</p>}
      {next && (
        <p className="flex w-full items-center justify-between gap-12 rounded-ctl bg-sunk px-16 py-12">
          <span className="flex min-w-0 flex-col">
            <span className="text-label text-ink-3">{t('restNext')}</span>
            <span className="truncate text-body font-semibold text-ink">
              {next.name} · {next.place}
            </span>
          </span>
          <span className="num shrink-0 text-body text-ink">{next.text}</span>
        </p>
      )}
      <div className="grid w-full grid-cols-[1fr_1fr_4fr] gap-8">
        <Button
          kind="second"
          onClick={() => {
            adjust(-step)
          }}
          disabled={state.phase === 'over'}
          aria-label={t('restLess', { s: step })}
          className="num"
        >
          −{step}
        </Button>
        <Button
          kind="second"
          onClick={() => {
            adjust(step)
          }}
          aria-label={t('restMore', { s: step })}
          className="num"
        >
          +{step}
        </Button>
        <Button
          kind="main"
          onClick={() => {
            endRest(workout)
          }}
        >
          {t('restDone')}
        </Button>
      </div>
    </div>
  )
}

// The rest in the first line of the docked panel (M1-30), where it covers
// nothing. The panel is a new one for each set, so a rest already running shows
// at once in it.
export function RestCountdown({
  workout,
  rest,
  onOpen,
}: {
  workout: Workout
  rest: RestView | null
  onOpen: () => void
}) {
  return (
    <AnimatePresence initial={false}>
      {rest && <RestPill workout={workout} rest={rest} onOpen={onOpen} />}
    </AnimatePresence>
  )
}

// A tap opens the sheet while the rest runs; once over, a tap stops the cue and
// ends the rest. The button is taller than the pill it shows, for the thumb.
function RestPill({
  workout,
  rest,
  onOpen,
}: {
  workout: Workout
  rest: RestView
  onOpen: () => void
}) {
  const t = useTranslations('workout')
  const reduced = useReducedMotion() ?? false
  const { state } = rest
  const over = state.phase === 'over'
  return (
    <motion.div
      className="shrink-0"
      initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      // Gone at once: the button beside it takes its room in the same moment.
      exit={{ opacity: 0, transition: instant }}
      transition={reduced ? reducedFade : { scale: pop, opacity: fade }}
    >
      <Pressable
        onClick={() => {
          if (over) endRest(workout)
          else onOpen()
        }}
        aria-label={over ? t('restStop') : t('restOpen', { time: clock(state.remainingMs) })}
        className="-my-8 block py-8"
      >
        <span
          className={`flex items-center gap-8 rounded-full py-8 pr-12 pl-8 text-label font-semibold ${over ? 'bg-accent text-accent-ink' : 'bg-ink text-bg'}`}
        >
          <span className="size-16">
            <Ring state={state} size="small" />
          </span>
          <span className="num">
            {over ? `+${clock(state.overdueMs)}` : clock(state.remainingMs)}
          </span>
        </span>
      </Pressable>
    </motion.div>
  )
}
