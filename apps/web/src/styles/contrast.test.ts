import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

// WCAG 2.2 AA for body text (1.4.3): every text level reads at 4.5:1 or more
// on the page, on a group and on a sunk row or track, and --short on its wash,
// in both schemes (Lighthouse's colour-contrast audit, M7-06 and M7-30).
const AA_TEXT = 4.5

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')

function block(selector: string): (name: string) => string {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`tokens.css has no "${selector}" block`)
  const text = css.slice(start, css.indexOf('}', start))
  return (name) => {
    const value = new RegExp(`--${name}:\\s*(#[0-9a-f]{6}|rgb\\([^)]*\\));`).exec(text)?.[1]
    if (value === undefined) throw new Error(`"${selector}" has no colour --${name}`)
    return value
  }
}

type Rgb = readonly number[]

const rgb = (hex: string): Rgb => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))

// A colour with an opacity, as the eye sees it over an opaque ground.
function over(value: string, ground: Rgb): Rgb {
  if (value.startsWith('#')) return rgb(value)
  const [r = 0, g = 0, b = 0, alpha = 1] = (value.match(/[\d.]+/g) ?? []).map(Number)
  return [r, g, b].map((channel, at) => channel * alpha + (ground[at] ?? 0) * (1 - alpha))
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((value) => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0)
}

function contrast(a: Rgb, b: Rgb): number {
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

  const bg = rgb(color('bg'))
  const group = rgb(color('surface-opaque'))

  it.each(['ink', 'ink-2', 'ink-3'])('--%s reads on the page and on a group', (ink) => {
    expect(contrast(rgb(color(ink)), bg)).toBeGreaterThanOrEqual(AA_TEXT)
    expect(contrast(rgb(color(ink)), group)).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it.each(['ink', 'ink-2', 'ink-3'])('--%s reads on a sunk row', (ink) => {
    // In a sheet or a dock, and in a translucent group on the page (dark).
    const onGroup = over(color('sunk'), over(color('surface'), bg))
    expect(contrast(rgb(color(ink)), rgb(color('sunk-opaque')))).toBeGreaterThanOrEqual(AA_TEXT)
    expect(contrast(rgb(color(ink)), onGroup)).toBeGreaterThanOrEqual(AA_TEXT)
  })

  it('--mark stands out on a group, and less than any text', () => {
    // WCAG 2.2 AA for graphics (1.4.11).
    expect(contrast(rgb(color('mark')), group)).toBeGreaterThanOrEqual(3)
    expect(contrast(rgb(color('mark')), group)).toBeLessThan(contrast(rgb(color('ink-3')), group))
  })

  it('--short reads on its wash in a group', () => {
    const wash = over(color('short-wash'), group)
    expect(contrast(rgb(color('short')), wash)).toBeGreaterThanOrEqual(AA_TEXT)
  })
})
