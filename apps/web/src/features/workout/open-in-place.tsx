'use client'

import { animate } from 'motion/react'
import { Component, type ReactNode } from 'react'

import { fade } from '@/ui/motion'

interface OpenInPlaceProps {
  // The `data-block` of the exercise or superset that is open.
  openId: string | null
  children: ReactNode
}

// The workout's exercises, of which one is open. Opening one closes the card
// above it, which would pull the tapped row up from under the finger, so the
// page scrolls by as much and the row keeps its place; its set table then fades
// in. The card takes no taps until then, so the second of two quick taps on a
// row, or on the check that finished the exercise before, presses nothing in
// it. A class, because only `getSnapshotBeforeUpdate` can read where the row
// stood just before the change.
export class OpenInPlace extends Component<OpenInPlaceProps> {
  private block(): HTMLElement | null {
    const { openId } = this.props
    return openId === null ? null : document.querySelector(`[data-block="${openId}"]`)
  }

  override getSnapshotBeforeUpdate(before: OpenInPlaceProps): number | null {
    if (before.openId === this.props.openId) return null
    return this.block()?.getBoundingClientRect().top ?? null
  }

  override componentDidUpdate(_props: OpenInPlaceProps, _state: unknown, top: number | null) {
    const block = this.block()
    if (top === null || block === null) return
    window.scrollBy({ top: block.getBoundingClientRect().top - top, behavior: 'instant' })
    const parts = [...block.querySelectorAll<HTMLElement>('[data-opens]')]
    if (parts.length === 0) return
    for (const part of parts) part.style.opacity = '0'
    block.style.pointerEvents = 'none'
    void animate(parts, { opacity: [0, 1] }, fade).then(() => {
      block.style.pointerEvents = ''
    })
  }

  override render() {
    return <div className="flex flex-col gap-12">{this.props.children}</div>
  }
}
