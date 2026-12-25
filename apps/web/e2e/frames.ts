import type { Page } from '@playwright/test'

export const SETTLED_MS = 700

interface Box {
  text: string
  top: number
  bottom: number
  left: number
}

/**
 * Runs `step` and returns the visible elements that match `selector` and hold
 * `text`, for each frame from before the step until the page has settled.
 */
export async function eachFrame(
  page: Page,
  { selector, text = '' }: { selector: string; text?: string },
  step: () => Promise<void>,
): Promise<Box[][]> {
  await page.evaluate(
    (wanted) => {
      const frames: Box[][] = []
      const sampling = { frames, running: true }
      Object.assign(window, { sampling })
      const sample = () => {
        if (!sampling.running) return
        const found = [...document.querySelectorAll(wanted.selector)].filter(
          (element) =>
            element.textContent.includes(wanted.text) &&
            element.getClientRects().length > 0 &&
            getComputedStyle(element).visibility === 'visible',
        )
        frames.push(
          found.map((element) => {
            const { top, bottom, left } = element.getBoundingClientRect()
            return { text: element.textContent, top: top + scrollY, bottom, left }
          }),
        )
        requestAnimationFrame(sample)
      }
      sample()
    },
    { selector, text },
  )
  await step()
  await page.waitForTimeout(SETTLED_MS)
  return page.evaluate(() => {
    const { sampling } = window as unknown as { sampling: { frames: Box[][]; running: boolean } }
    sampling.running = false
    return sampling.frames
  })
}

/** Every place the element had, in order; whole pixels. */
export function places(frames: Box[][], edge: 'top' | 'left'): number[] {
  return [...new Set(frames.flatMap((boxes) => boxes.map((box) => Math.round(box[edge]))))]
}
