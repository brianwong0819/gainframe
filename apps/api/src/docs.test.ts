import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { describe, expect, it } from 'vitest'

// The documents are split between the files a session reads and the archive,
// so a link or a lesson number can be left pointing at nothing by a move.
const root = join(import.meta.dirname, '../../..')
const files = execFileSync(
  'git',
  [
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '*.md',
    '*.ts',
    '*.tsx',
    '*.js',
    '*.yml',
  ],
  { cwd: root, encoding: 'utf8' },
)
  .split('\n')
  .filter((file) => file !== '' && existsSync(join(root, file)))
const read = (file: string) => readFileSync(join(root, file), 'utf8')

describe('the documents', () => {
  it('have no broken relative link', () => {
    const broken = files
      .filter((file) => file.endsWith('.md'))
      .flatMap((file) =>
        [...read(file).matchAll(/\]\((?![a-z]+:|#)([^)\s#]+)[^)\s]*\)/g)]
          .map(([, target = '']) => target)
          .filter((target) => !existsSync(join(root, dirname(file), target)))
          .map((target) => `${file}: ${target}`),
      )
    expect(broken).toEqual([])
  })

  it('name only lessons that exist', () => {
    const lessons = read('docs/LESSONS.md') + read('docs/archive/lessons.md')
    const known = new Set([...lessons.matchAll(/^### (L-\d{3}) /gm)].map((match) => match[1]))
    // L-000 is the template's number.
    const unknown = files.flatMap((file) =>
      [...read(file).matchAll(/\bL-\d{3}\b/g)]
        .filter((match) => match[0] !== 'L-000' && !known.has(match[0]))
        .map((match) => `${file}: ${match[0]}`),
    )
    expect(unknown).toEqual([])
  })
})
