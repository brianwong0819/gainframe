import { Fragment } from 'react'

import { SEPARATOR } from '@/i18n/keep-together'

// Short facts in a row ("Beginner · 3 days a week · 35–40 min"): a line breaks
// between two of them, never inside one.
export function Facts({ facts }: { facts: readonly string[] }) {
  return facts.map((fact, index) => (
    <Fragment key={fact}>
      <span className="whitespace-nowrap">
        {fact}
        {index < facts.length - 1 && SEPARATOR.trimEnd()}
      </span>{' '}
    </Fragment>
  ))
}
