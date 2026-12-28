'use client'

import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'motion/react'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

import { CloseIcon } from './close-icon'
import { dragSettle, fade, reducedFade, std } from './motion'
import { Pressable } from './pressable'
import { SettleScope } from './settle-gate'
import { useVisualViewport } from './use-visual-viewport'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  closeLabel: string
  children: ReactNode
  // Keeps the panel at its full height whatever its content, for a list that
  // a search shortens.
  fullHeight?: boolean
}

// A downward drag past this distance (px) or speed (px/s) closes the sheet.
const DISMISS_DISTANCE = 120
const DISMISS_VELOCITY = 600

/**
 * A bottom sheet on a native modal <dialog>, which brings focus trapping, the
 * Escape key and an inert page behind it. The panel rises with `std` over a
 * fading scrim; with Reduce Motion both only fade. The dialog closes after the
 * exit animation, so the panel is seen leaving. It closes with the close
 * button, a tap on the scrim, Escape, or a downward drag of its header. The
 * panel itself takes focus on opening, so a form field does not raise the
 * keyboard until the user taps it. That focus must not scroll: the panel
 * still sits below the screen at that moment, and WebKit would scroll it into
 * view for one frame before the entry animation starts.
 *
 * It rises once the Dexie reads of its content have returned (`SettleScope`):
 * a panel that grows after it has opened moves its header, and with it the close
 * button, from under a tap (L-144). A read made above the sheet belongs in
 * `open`.
 */
export function Sheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
  fullHeight = false,
}: SheetProps) {
  const drag = useDragControls()
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const reduced = useReducedMotion() ?? false
  // Kept until the panel is gone: opened again on its way out, it is the same one.
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const element = dialog.current
    if (open && ready && element && !element.open) {
      element.showModal()
      panel.current?.focus({ preventScroll: true })
    }
  }, [open, ready])

  // The dialog follows the visual viewport while open, so the panel sits on
  // the keyboard, not under it.
  useVisualViewport(dialog, open)

  const hidden = reduced ? { opacity: 0 } : { y: '100%' }
  const shown = reduced ? { opacity: 1 } : { y: 0 }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="sheet-dialog"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <AnimatePresence
        onExitComplete={() => {
          dialog.current?.close()
          setReady(false)
        }}
      >
        {open && (
          <motion.div
            key="scrim"
            className="sheet-scrim"
            initial={{ opacity: 0 }}
            animate={{ opacity: ready ? 1 : 0 }}
            exit={{ opacity: 0 }}
            transition={reduced ? reducedFade : fade}
            onClick={onClose}
          />
        )}
        {open && (
          <motion.div
            key="panel"
            className={fullHeight ? 'sheet-panel sheet-panel-full' : 'sheet-panel'}
            initial={hidden}
            animate={ready ? shown : hidden}
            exit={hidden}
            transition={reduced ? reducedFade : std}
            ref={panel}
            tabIndex={-1}
            drag="y"
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 1 }}
            dragTransition={dragSettle}
            onDragEnd={(_, info) => {
              if (info.offset.y > DISMISS_DISTANCE || info.velocity.y > DISMISS_VELOCITY) onClose()
            }}
          >
            <div
              className="sheet-header"
              onPointerDown={(event) => {
                drag.start(event)
              }}
            >
              <span className="sheet-grab" aria-hidden />
              <div className="flex items-start justify-between gap-12">
                {/* Its first line stands level with the close button. */}
                <h2 id={titleId} className="min-w-0 pt-8 text-section wrap-anywhere">
                  {title}
                </h2>
                <Pressable
                  aria-label={closeLabel}
                  onClick={onClose}
                  className="shrink-0 rounded-full bg-sunk p-12 text-ink-2"
                >
                  <CloseIcon />
                </Pressable>
              </div>
            </div>
            <SettleScope
              onSettled={() => {
                setReady(true)
              }}
            >
              {children}
            </SettleScope>
          </motion.div>
        )}
      </AnimatePresence>
    </dialog>
  )
}
