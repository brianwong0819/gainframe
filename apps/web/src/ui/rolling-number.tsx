'use client'

import { AnimatePresence, motion, type Variants } from 'motion/react'
import { useState } from 'react'

import { ROLL_STAGGER_S, std } from './motion'
import { rollPlaces } from './roll-places'

const graphemes = new Intl.Segmenter()

// A rising number rolls up, a falling one down; text that is not a number rolls up.
function direction(previous: string, next: string): 1 | -1 {
  return Number(next) < Number(previous) ? -1 : 1
}

// Functions of the roll direction; AnimatePresence hands the current direction
// to a character that is leaving, so it exits the way the new one enters.
const roll: Variants = {
  enter: (sign: number) => ({ y: `${String(sign * 100)}%`, opacity: 0 }),
  center: { y: 0, opacity: 1 },
  exit: (sign: number) => ({ y: `${String(sign * -100)}%`, opacity: 0 }),
}

/**
 * Text whose characters roll into place when it changes: each changed
 * character slides out and its replacement slides in with `std`, one 28 ms
 * after the other. Characters are keyed by their place in the number
 * (`rollPlaces`), so 9 → 10 rolls the ones digit and brings in the tens, and
 * 47.5 → 50 rolls the tens and the ones. A leaving character shares the grid
 * cell of its successor. Taken out of the flow (`popLayout`), Motion holds it
 * where it stood on the screen, which is beside its place when the number
 * changes width (L-134).
 * With Reduce Motion, Motion skips the slide and only the fade remains.
 */
export function RollingNumber({ value }: { value: string }) {
  const [shown, setShown] = useState(value)
  const [sign, setSign] = useState<1 | -1>(1)
  if (value !== shown) {
    setSign(direction(shown, value))
    setShown(value)
  }
  const chars = Array.from(graphemes.segment(value), (part) => part.segment)
  const places = rollPlaces(chars)
  return (
    <span className="inline-flex overflow-hidden">
      {chars.map((char, index) => (
        <span key={places[index]} className="inline-grid">
          <AnimatePresence initial={false} custom={sign}>
            <motion.span
              key={char}
              className="col-start-1 row-start-1"
              custom={sign}
              variants={roll}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ ...std, delay: index * ROLL_STAGGER_S }}
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  )
}
