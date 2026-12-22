import { expect, type Page } from '@playwright/test'
import { z } from 'zod'

// Reading along a chart, timed. bw has no Mac for the Safari timeline, so
// every animation frame during the drag is timed here (WebKit in CI). A shared
// CI runner drops a stray frame now and then, so the 95th percentile is judged,
// and a single frame fails only when a person would see it as a stall (L-054).
// The tests that call this are tagged @timing, which CI runs with one worker.
const P95_FRAME_MS = 34
const STALL_FRAME_MS = 100
const MIN_MOVES = 40
// The plot's own margin at each side of its points (`INSET / 2` in plot.tsx).
const EDGE = 4

/**
 * Drags over a chart's `points` evenly spaced points, from the last to the
 * first and back until there are enough frames to judge, one point per
 * animation frame. Every move therefore changes the reading, so no idle frame
 * dilutes the percentile (L-056). Ends with the finger down on the first point.
 */
export async function dragAlongChart(page: Page, points: number) {
  const box = await page.locator('[data-chart-touch]').boundingBox()
  if (box === null) throw new Error('the chart has no touch area')
  const y = box.y + box.height / 2
  const gap = (box.width - 2 * EDGE) / (points - 1)
  const xOf = (point: number) => box.x + EDGE + gap * point

  const toFirst = Array.from({ length: points - 1 }, (_, index) => points - 2 - index)
  const toLast = Array.from({ length: points - 1 }, (_, index) => index + 1)
  const stops = [...toFirst]
  while (stops.length < MIN_MOVES) stops.push(...toLast, ...toFirst)

  await page.evaluate(() => {
    const frames: number[] = []
    let last = performance.now()
    const tick = (now: number) => {
      frames.push(now - last)
      last = now
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
    // -1 marks where the finger came down, so a failure shows whether the
    // long frame belongs to the first read or to the drag itself.
    window.addEventListener('pointerdown', () => frames.push(-1), { capture: true })
    Object.assign(window, { chartFrames: frames })
  })
  await page.mouse.move(xOf(points - 1), y)
  await page.mouse.down()
  const places: string[] = []
  for (const stop of stops) {
    await page.mouse.move(xOf(stop), y)
    places.push(
      await page.evaluate(
        () =>
          new Promise<string>((resolve) => {
            requestAnimationFrame(() => {
              resolve(
                document.querySelector<HTMLElement>('[data-chart-hairline]')?.style.transform ?? '',
              )
            })
          }),
      ),
    )
  }
  expect(new Set(places).size, 'points the hairline stopped at').toBe(points)

  const frames = z
    .array(z.number())
    .parse(await page.evaluate((): unknown => Reflect.get(window, 'chartFrames')))
    .slice(1)
  const durations = frames.filter((frame) => frame >= 0)
  expect(durations.length).toBeGreaterThanOrEqual(stops.length)
  // The messages list every frame, so a failure shows where the long ones fell.
  const log = frames.map((frame) => (frame < 0 ? 'down' : String(Math.round(frame)))).join(' ')
  const sorted = durations.toSorted((a, b) => a - b)
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1] ?? Infinity
  expect(p95, log).toBeLessThan(P95_FRAME_MS)
  expect(Math.max(...durations), log).toBeLessThan(STALL_FRAME_MS)
}
