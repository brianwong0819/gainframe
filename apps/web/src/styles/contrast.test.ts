import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

// WCAG 2.2 AA for body text (1.4.3): every text level reads at 4.5:1 or more
// on the page and on a group, in both schemes (Lighthouse's colour-contrast
// audit, M7-06).
const AA_TEXT = 4.5

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')

function block(selector: string): (name: string) => string {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`tokens.css has no "${selector}" block`)
  const text = css.slice(start, css.indexOf('}', start))
  return (name) => {
    const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{6});`).exec(text)?.[1]
    if (value === undefined) throw new Error(`"${selector}" has no hex --${name}`)
    return value
  }
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05)
}

describe.each([
  [':root', 'light'],
  [":root:not([data-theme='light'])", 'dark (system)'],
  [":root[data-theme='dark']", 'dark (forced)'],
])('text contrast in %s (%s)', (selector) => {
  const read = block(selector)
  // The light block holds every colour; a dark block overrides the page and
  // text colours, and its groups use --surface-opaque.
  const light = block(':root')
  const color = (name: string) => {
    try {
      return read(name)
    } catch {
      return light(name)
    }
  }

  it.each(['ink', 'ink-2', 'ink-3'])('--%s reads on the page and on a group', (ink) => {
    expect(contrast(color(ink), color('bg'))).toBeGreaterThanOrEqual(AA_TEXT)
    expect(contrast(color(ink), color('surface-opaque'))).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
