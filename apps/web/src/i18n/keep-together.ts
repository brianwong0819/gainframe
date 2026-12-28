import { NO_BREAK_SPACE } from '@/ui/no-break-space'

/** Between two facts on one line: a line may end with it, never start with it. */
export const SEPARATOR = `${NO_BREAK_SPACE}· `

// After a figure stands a unit or a counting word: any Chinese one, or one of these.
const beforeUnit =
  /(?<=\d| g) (?=\p{Script=Han}|(?:kg|lb|g|kcal|cm|km|min|h|days?|weeks?|months?|sets?|reps?|times?|protein)(?![A-Za-z]))/gu
// "Nov 4", the short month of an English date and its day.
const beforeDay = /(?<=\b[A-Z][a-z]{2}) (?=\d)/g

/** Keeps a figure on one line with its unit, a day with its month, and a separator with what it follows. */
export function keepTogether(text: string): string {
  return text
    .replaceAll(' · ', SEPARATOR)
    .replace(beforeUnit, NO_BREAK_SPACE)
    .replace(beforeDay, NO_BREAK_SPACE)
}
