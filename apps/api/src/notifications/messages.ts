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
  }
> = {
  zh: {
    proteinNudgeTitle: '睡前把蛋白补上',
    proteinNudgeBody: ({ day, sets, gapG }) =>
      `${day === null ? '今天练了 ' : `今天练了${day} · `}${String(sets)} 组 · 还差 ${String(gapG)} g 蛋白质`,
  },
  en: {
    proteinNudgeTitle: 'Close the protein gap before bed',
    proteinNudgeBody: ({ day, sets, gapG }) =>
      `${day === null ? '' : `Trained ${day} today · `}${String(sets)} working sets${day === null ? ' today' : ''} · ${String(gapG)} g protein to go`,
  },
}
