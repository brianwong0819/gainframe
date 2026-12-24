import { domainConfig } from '../config.ts'
import { type FunFact, type FunFactInput, type FunTemplate, statsOf } from './fun-fact-kit.ts'
import { food, habit, time } from './fun-facts-daily.ts'
import { body, strength, volume } from './fun-facts-training.ts'

const config = domainConfig.funFacts

/** Every fun fact template, in its group's order. */
export const FUN_FACT_TEMPLATES: readonly FunTemplate[] = [
  ...body,
  ...strength,
  ...volume,
  ...time,
  ...food,
  ...habit,
]

/** Every template's id, for the wording catalogs' test. */
export const FUN_FACT_IDS: readonly string[] = FUN_FACT_TEMPLATES.map(({ id }) => id)

/**
 * The fun facts of "换个说法" ("Since day one" in docs/design/journey.md)
 * that hold for the user: each template's figures come from the user's own
 * data and the cited references, and a template whose condition is not met
 * gives none.
 */
export function funFacts(input: FunFactInput): FunFact[] {
  const stats = statsOf(input)
  return FUN_FACT_TEMPLATES.flatMap(({ id, group, fact }) => {
    const made = fact(stats)
    return made === null ? [] : [{ id, group, ...made }]
  })
}

/**
 * One of `facts` at `random` (0 to 1), never one of the last `noRepeat` ids
 * in `recent` (oldest first) while another is left; never the latest when
 * there is a second fact.
 */
export function pickFunFact(
  facts: readonly FunFact[],
  recent: readonly string[],
  random: number,
): FunFact | null {
  const shown = new Set(recent.slice(-config.noRepeat))
  const latest = recent.at(-1)
  const fresh = facts.filter(({ id }) => !shown.has(id))
  const pool =
    fresh.length > 0 ? fresh : facts.filter(({ id }) => facts.length === 1 || id !== latest)
  return pool[Math.min(pool.length - 1, Math.floor(random * pool.length))] ?? null
}
