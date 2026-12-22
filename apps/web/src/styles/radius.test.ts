import { globSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8')
const src = fileURLToPath(new URL('..', import.meta.url))

// Tailwind ignores a class whose token does not exist, so a misspelt radius
// leaves square corners without an error (L-074).
describe('corner radius classes', () => {
  it('all name a radius of the theme', () => {
    const known = new Set([...css.matchAll(/--radius-([a-z]+):/g)].map((match) => match[1]))
    const files = globSync('**/*.tsx', { cwd: src })
    expect(files.length).toBeGreaterThan(0)
    const unknown = files.flatMap((file) =>
      [...readFileSync(`${src}/${file}`, 'utf8').matchAll(/\brounded-([a-z]+)\b/g)]
        .filter((match) => !known.has(match[1]))
        .map((match) => `${file}: ${match[0]}`),
    )
    expect(unknown).toEqual([])
  })
})
