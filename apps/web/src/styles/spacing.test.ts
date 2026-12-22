import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8')
const src = fileURLToPath(new URL('..', import.meta.url))

// The utilities that take a step of the spacing scale; a fraction (`w-1/2`)
// does not.
const utility =
  /(?<![\w-])-?(?:gap|gap-[xy]|space-[xy]|[pm][xytrbl]?|scroll-[pm][xytrbl]?|size|(?:min-|max-)?[wh]|basis|inset|inset-[xy]|top|right|bottom|left|translate-[xy])-(\d+)(?![\w/.%-])/g

// Tailwind ignores a class whose token does not exist, so a step outside the
// scale leaves no space at all, without an error (L-095).
describe('spacing classes', () => {
  it('all name a step of the scale', () => {
    const known = new Set([...css.matchAll(/--spacing-(\d+):/g)].map((match) => match[1]))
    const files = globSync('**/*.tsx', { cwd: src })
    expect(files.length).toBeGreaterThan(0)
    const unknown = files.flatMap((file) =>
      [...readFileSync(`${src}/${file}`, 'utf8').matchAll(utility)]
        .filter((match) => !known.has(match[1]))
        .map((match) => `${file}: ${match[0]}`),
    )
    expect(unknown).toEqual([])
  })
})
