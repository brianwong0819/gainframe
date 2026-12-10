import type { Messages } from 'next-intl'

type Catalog = Messages['journey']['funFacts']
type Facts = Catalog['fact']

/** A fun fact template id with wording in the catalogs. */
export type FactId = keyof Facts
/** A fact whose graphic is a unit grid, with a legend for its cells. */
export type UnitFactId = { [K in FactId]: 'unit' extends keyof Facts[K] ? K : never }[FactId]
export type LabelKey = keyof Catalog['labels']

/** Narrows the ids and keys the domain gives as strings to the catalog's. */
export function factKeys(catalog: Catalog) {
  return {
    isFact: (id: string): id is FactId => Object.hasOwn(catalog.fact, id),
    isUnitFact: (id: FactId): id is UnitFactId => 'unit' in catalog.fact[id],
    isLabel: (key: string): key is LabelKey => Object.hasOwn(catalog.labels, key),
  }
}
