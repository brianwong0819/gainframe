// What `pnpm eval:summary` checks in a weekly report beyond the reply schema
// (M5-07). The schema (`weeklyReportReplySchema`) already fails an unknown
// reference, a stray brace and a digit outside a reference, with one retry;
// these catch what it lets through: a number written as a word, a unit said
// twice in the filled text, spacing the app adds itself, emoji or markdown, and a report that misses
// its week's main point or the words a case asks for.
import { type Fact, fillFacts, type Locale, type WeeklyReport } from '@gainframe/shared'

import type { SummaryCase } from './cases.ts'

const REFERENCE = /\{([^{}]*)\}/g

// The parts of a report: the past week, and the focus for the next.
type Part = keyof WeeklyReport[Locale]

// Number words that state a quantity no fact backs. "one" and zh numerals
// count when a measure word follows them, so "one focus", 一起 and 下一周
// pass while "one more set" and 三次 fail. "a few sets" and 几组 name no figure.
const NUMBER_WORDS: Readonly<Record<Locale, RegExp>> = {
  en: /\bone (?:more|extra|set|rep|day|workout|session|meal|week)|\b(?:zero|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|hundred|twice|half|double)\b/i,
  zh: /[零二两三四五六七八九十百千万]几?[次天组个周项克公倍成]|一[次天组个项倍成半]|一半/,
}

// In the focus for the next week 一次 is the article of "a workout" (完成一次完整训练),
// not a figure. After 多, 再, 加 or 增加 it is an amount, like "one more set".
const ZH_ARTICLE = /(?<!(?:多|再|加)[^，。；]{0,3})一[次天组个项]/g

// A unit or its noun said twice once the figures are filled in, in a way
// `fillFacts` does not mend: "7 days of logged days", 训练完成 4 次训练.
const REPEATED: Readonly<Record<Locale, RegExp>> = {
  en: /\b([a-z]{3,})\s+\1\b|\d (set|day|workout|record)s? (?:[a-z]+ ){0,2}\2s\b/i,
  zh: /(?<!\d 次)训练[^\d，。；]{0,2}\s?\d+ 次训练|(?<!\d 项)纪录[^\d，。；]{0,2}\s?\d+ 项纪录|\d ([次天组项周])\s?(?:\1|个)/,
}

function textIssues(
  text: string,
  facts: Readonly<Record<string, Fact>>,
  locale: Locale,
  part: Part,
): string[] {
  const issues: string[] = []
  if (REPEATED[locale].test(fillFacts(text, facts, locale) ?? '')) issues.push('a unit said twice')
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
  { says, avoids }: Pick<SummaryCase, 'says' | 'avoids'> = {},
): string[] {
  const issues: string[] = []
  for (const locale of ['zh', 'en'] as const) {
    for (const part of ['summary', 'next'] as const) {
      for (const issue of textIssues(report[locale][part], facts, locale, part)) {
        issues.push(`${locale}.${part}: ${issue}`)
      }
    }
    const text = `${report[locale].summary} ${report[locale].next}`
    const used = referencesOf(text)
    if (!mentions.some((name) => used.has(name))) {
      issues.push(`${locale}: refers to none of ${mentions.map((name) => `{${name}}`).join(', ')}`)
    }
    if (says !== undefined && !says[locale].test(text)) {
      issues.push(`${locale}: says none of ${says[locale].source}`)
    }
    const avoided = avoids?.[locale].exec(text)
    if (avoided) issues.push(`${locale}: says "${avoided[0]}"`)
  }
  return issues
}

/** Whether both languages refer to the same facts, as the prompt asks. */
export function sameFacts(report: WeeklyReport): boolean {
  const zh = referencesOf(`${report.zh.summary} ${report.zh.next}`)
  const en = referencesOf(`${report.en.summary} ${report.en.next}`)
  return zh.size === en.size && [...zh].every((name) => en.has(name))
}
