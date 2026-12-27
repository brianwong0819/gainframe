// What `pnpm eval:summary` checks in a weekly report beyond the reply schema
// (M5-07). The schema (`weeklyReportReplySchema`) already fails an unknown
// reference, a stray brace and a digit outside a reference, with one retry;
// these catch what it lets through: a number written as a word, a unit repeated after a reference,
// spacing the app adds itself, emoji or markdown, and a report that misses
// its week's main point.
import { type Fact, fillFacts, type Locale, type WeeklyReport } from '@gainframe/shared'

const REFERENCE = /\{([^{}]*)\}/g

// The parts of a report: the past week, and the focus for the next.
type Part = keyof WeeklyReport[Locale]

// Number words that state a quantity no fact backs. "one" and zh numerals
// count when a measure word follows them, so "one focus", 一起 and 下一周
// pass while "one more set" and 三次 fail.
const NUMBER_WORDS: Readonly<Record<Locale, RegExp>> = {
  en: /\bone (?:more|extra|set|rep|day|workout|session|meal|week)|\b(?:zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|hundred|twice|half|double)\b/i,
  zh: /[零二两三四五六七八九十百千万几][次天组个周项克公倍成]|一[次天组个项倍成半]|一半/,
}

// In the focus for the next week 一次 is the article of "a workout" (完成一次完整训练),
// not a figure. After 多, 再, 加 or 增加 it is an amount, like "one more set".
const ZH_ARTICLE = /(?<!(?:多|再|加)[^，。；]{0,3})一[次天组个项]/g

// zh measure words that already end a filled fact ("3 次训练", "5 天").
const ZH_MEASURE = /^\s*(?:次|天|组|个|周|项|公斤|千克|克|kg|g|%)/

// The unit word the app writes after a fact's value: "workouts", "次训练".
function unitWord(name: string, facts: Readonly<Record<string, Fact>>, locale: Locale): string {
  const filled = fillFacts(`{${name}}`, facts, locale) ?? ''
  return filled.replace(/^[+-]?[\d.]+\s*/, '')
}

const singular = (word: string) => word.toLowerCase().replace(/s$/, '')

function repeatedUnits(
  text: string,
  facts: Readonly<Record<string, Fact>>,
  locale: Locale,
): string[] {
  const issues: string[] = []
  for (const match of text.matchAll(REFERENCE)) {
    const name = match[1] ?? ''
    if (!Object.hasOwn(facts, name)) continue
    const after = text.slice(match.index + match[0].length)
    const unit = unitWord(name, facts, locale)
    const repeated =
      locale === 'zh'
        ? ZH_MEASURE.test(after) || (unit !== '' && after.trimStart().startsWith(unit))
        : unit !== '' &&
          singular(after.trimStart().split(/[\s,.;:]/)[0] ?? '') ===
            singular(unit.split(' ')[0] ?? '')
    if (repeated) issues.push(`a unit written after {${name}}`)
  }
  return issues
}

function textIssues(
  text: string,
  facts: Readonly<Record<string, Fact>>,
  locale: Locale,
  part: Part,
): string[] {
  const issues = repeatedUnits(text, facts, locale)
  const rest = text.replace(REFERENCE, '')
  const counted = locale === 'zh' && part === 'next' ? rest.replace(ZH_ARTICLE, '') : rest
  if (NUMBER_WORDS[locale].test(counted)) issues.push('a number written as a word')
  if (locale === 'zh' && /\s\{|\}\s/.test(text)) issues.push('a space next to a reference')
  if (/\p{Extended_Pictographic}/u.test(text)) issues.push('an emoji')
  if (/\*\*|`|^\s*[#>-]/m.test(text)) issues.push('markdown')
  return issues
}

/** The fact names a text refers to. */
export function referencesOf(text: string): Set<string> {
  return new Set([...text.matchAll(REFERENCE)].map(([, name = '']) => name))
}

/**
 * Every problem with one report of a snapshot, each prefixed with where it
 * is ("zh.summary: …"). Empty when the report passes.
 */
export function reportIssues(
  report: WeeklyReport,
  facts: Readonly<Record<string, Fact>>,
  mentions: readonly string[],
): string[] {
  const issues: string[] = []
  for (const locale of ['zh', 'en'] as const) {
    for (const part of ['summary', 'next'] as const) {
      for (const issue of textIssues(report[locale][part], facts, locale, part)) {
        issues.push(`${locale}.${part}: ${issue}`)
      }
    }
    const used = referencesOf(`${report[locale].summary} ${report[locale].next}`)
    if (!mentions.some((name) => used.has(name))) {
      issues.push(`${locale}: refers to none of ${mentions.map((name) => `{${name}}`).join(', ')}`)
    }
  }
  return issues
}

/** Whether both languages refer to the same facts, as the prompt asks. */
export function sameFacts(report: WeeklyReport): boolean {
  const zh = referencesOf(`${report.zh.summary} ${report.zh.next}`)
  const en = referencesOf(`${report.en.summary} ${report.en.next}`)
  return zh.size === en.size && [...zh].every((name) => en.has(name))
}
