import { toSimplified } from './simplified-characters.ts'

// Anything named in Chinese and English, optionally with aliases: exercises
// and the foods of the library. A custom exercise may lack either name. `first`
// marks an item listed before the others that match equally well.
interface Searchable {
  nameZh: string | null
  nameEn: string | null
  aliases?: readonly string[]
  first?: boolean
}

// A text as search compares it: as written, without its spaces, and with each
// English word in the singular. Spaces around the singular words let only whole
// words match, so "nuts" does not find "coconut" nor "fries" "fried".
interface Term {
  whole: string
  singular: string
}

// "eggs" → "egg", "tomatoes" → "tomato", "sandwiches" → "sandwich". "cherry",
// "cherries", "cookie" and "cookies" all end in "i", so the two spellings of a
// singular need no word list; nor do "raise", "raises", "box" and "boxes", which
// lose their "e". Both sides of a comparison go through this, so the result need
// not be a word.
function singularOf(word: string): string {
  if (!/^[a-z]{3,}$/.test(word)) return word
  return word
    .replace(/([^su])s$/, '$1')
    .replace(/([a-z]{3})(?:ie|y)$/, '$1i')
    .replace(/(o|[cs]h|[sxz])e$/, '$1')
}

// Case, width, spaces and punctuation do not matter: "Push-up", "pushup" and
// "ＰＵＳＨ ＵＰ" are the same term. Nor do traditional characters and the two
// spellings of yogurt; "yogh" is replaced rather than the whole word, so a
// half-typed one matches too.
function toTerm(text: string): Term {
  const written = toSimplified(text.normalize('NFKC').toLowerCase())
    .replaceAll('yogh', 'yog')
    .split(/[\p{P}\p{Z}\s]+/u)
    .filter((word) => word !== '')
  return {
    whole: written.join(''),
    singular: ` ${written.map(singularOf).join(' ')} `,
  }
}

// Every keystroke compares every name of the library, which rarely change.
const known = new Map<string, Term>()

function nameTerm(name: string): Term {
  const term = known.get(name) ?? toTerm(name)
  known.set(name, term)
  return term
}

function terms(item: Searchable): Term[] {
  return [item.nameZh, item.nameEn, ...(item.aliases ?? [])]
    .filter((name) => name !== null)
    .map(nameTerm)
}

// 0: a name or alias is the query; 1: one starts with it; 2: one contains it;
// 3: every word of the query appears somewhere in the names and aliases; null:
// no match.
function rank(item: Searchable, query: Term, words: readonly Term[]): number | null {
  const names = terms(item)
  const some = (test: (name: string, wanted: string) => boolean) =>
    names.some((name) => test(name.whole, query.whole) || test(name.singular, query.singular))
  if (some((name, wanted) => name === wanted)) return 0
  if (some((name, wanted) => name.startsWith(wanted))) return 1
  if (some((name, wanted) => name.includes(wanted))) return 2
  const all = names.flatMap((name) => [name.whole, name.singular]).join(' ')
  return words.every((word) => all.includes(word.whole) || all.includes(word.singular)) ? 3 : null
}

// Items whose Chinese name, English name or aliases match `query`, best match
// first; equal matches list the ones marked `first`, then keep their input
// order. An empty query returns every item.
export function searchByName<T extends Searchable>(items: readonly T[], query: string): T[] {
  const wanted = toTerm(query)
  if (wanted.whole === '') return [...items]
  const words = query
    .split(/\s+/u)
    .map(toTerm)
    .filter(({ whole }) => whole !== '')
  return items
    .map((item, index) => ({ item, index, rank: rank(item, wanted, words) }))
    .filter((hit): hit is typeof hit & { rank: number } => hit.rank !== null)
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(b.item.first ?? false) - Number(a.item.first ?? false) ||
        a.index - b.index,
    )
    .map((hit) => hit.item)
}
