import type { Locale } from '@gainframe/shared'

// The notifications the server writes itself (M5-03 onward), in each language
// a device can register (`push_subscriptions.locale`). Every other user-facing
// string lives in the web app's catalogs; the device sends its own wording for
// the notifications it starts (the test notification, the rest alarm).
export const messages: Record<
  Locale,
  {
    proteinNudgeTitle: string
    proteinNudgeBody: (input: { day: string | null; sets: number; gapG: number }) => string
    plateauTitle: (input: { exercise: string; weeks: number }) => string
    plateauBody: string
  }
> = {
  zh: {
    proteinNudgeTitle: '睡前把蛋白补上',
    proteinNudgeBody: ({ day, sets, gapG }) =>
      `${day === null ? '今天练了 ' : `今天练了${day} · `}${String(sets)} 组 · 还差 ${String(gapG)} g 蛋白质`,
    plateauTitle: ({ exercise, weeks }) => `${exercise} ${String(weeks)} 周没涨`,
    plateauBody: '看看为什么，以及下一步怎么练',
  },
  en: {
    proteinNudgeTitle: 'Close the protein gap before bed',
    proteinNudgeBody: ({ day, sets, gapG }) =>
      `${day === null ? '' : `Trained ${day} today · `}${String(sets)} working sets${day === null ? ' today' : ''} · ${String(gapG)} g protein to go`,
    plateauTitle: ({ exercise, weeks }) => `${exercise}: no record for ${String(weeks)} weeks`,
    plateauBody: 'See why, and what to try next',
  },
}
