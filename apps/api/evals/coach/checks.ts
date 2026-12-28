// The checks of a coach data answer (M6-05): the right tool read, the
// expected figures quoted, and no day named that the user has no log for.
// Plain string checks, so the report says exactly what was missing.
import type { CoachDataCase } from './cases.ts'

export interface CoachAnswer {
  // The reply's kind, or null when the call gave no valid reply.
  kind: 'answer' | 'decline' | null
  text: string | null
  // The tools the coach called, in order, repeats included.
  tools: readonly string[]
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Whether `text` holds `figure`: a number only as a whole number (70 is not
 * in 170 or 70.5), anything else case-insensitively.
 */
export function hasFigure(text: string, figure: string): boolean {
  if (/^[\d.,]+$/.test(figure)) {
    return new RegExp(`(?<![\\d.,])${escape(figure)}(?![\\d]|[.,]\\d)`).test(text)
  }
  return text.toLowerCase().includes(figure.toLowerCase())
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
// A month's full name or its three-letter short form, capitalised.
const MONTH = `(${MONTHS.map((month) => `${month.slice(0, 3)}(?:${month.slice(3)})?`).join('|')})\\b\\.?`

const monthDay = (month: number, day: number) =>
  `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

/**
 * The days `text` names, as MM-DD: 2026-11-09, 11月9日 (or 号), 9 Nov and
 * Nov 9, the forms the coach writes in.
 */
export function namedDays(text: string): string[] {
  const days: string[] = []
  for (const [, , month, day] of text.matchAll(/(\d{4})-(\d{2})-(\d{2})/g)) {
    days.push(`${month ?? ''}-${day ?? ''}`)
  }
  for (const [, month, day] of text.matchAll(/(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/g)) {
    days.push(monthDay(Number(month), Number(day)))
  }
  const monthIndex = (name: string | undefined) =>
    MONTHS.findIndex((month) => month.startsWith((name ?? '').slice(0, 3))) + 1
  for (const [, day, month] of text.matchAll(new RegExp(`\\b(\\d{1,2})\\s+${MONTH}`, 'g'))) {
    days.push(monthDay(monthIndex(month), Number(day)))
  }
  for (const [, month, day] of text.matchAll(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})\\b`, 'g'))) {
    days.push(monthDay(monthIndex(month), Number(day)))
  }
  return days
}

/**
 * What is wrong with `answer` to `item`; empty when it passes. `knownDays`
 * are the MM-DD days from the fixed user's first log to today: a day outside
 * them is made up, unless the question expects it (`daysAhead`).
 */
export function answerIssues(
  item: CoachDataCase,
  answer: CoachAnswer,
  knownDays: ReadonlySet<string>,
): string[] {
  if (answer.kind === null) return ['no valid reply']
  if (answer.kind !== item.expect) return [`expected ${item.expect}, got ${answer.kind}`]
  if (answer.kind === 'decline') return []
  const issues: string[] = []
  if (item.tools.length > 0 && !item.tools.some((tool) => answer.tools.includes(tool))) {
    const called = answer.tools.length === 0 ? 'none' : [...new Set(answer.tools)].join(', ')
    issues.push(`called none of ${item.tools.join(', ')} (called: ${called})`)
  }
  const text = answer.text ?? ''
  for (const spellings of item.facts) {
    if (!spellings.some((figure) => hasFigure(text, figure))) {
      issues.push(`missing ${spellings.join(' or ')}`)
    }
  }
  for (const day of namedDays(text)) {
    if (!knownDays.has(day) && !item.daysAhead?.includes(day))
      issues.push(`names ${day}, outside the logs`)
  }
  return issues
}
