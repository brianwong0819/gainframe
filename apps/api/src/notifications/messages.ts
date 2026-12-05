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
    weeklyTitle: string
    weeklyBody: (input: {
      workouts: number
      sets: number
      onTargetDays: number | null
      loggedDays: number
    }) => string
  }
> = {
  zh: {
    proteinNudgeTitle: '睡前把蛋白补上',
    proteinNudgeBody: ({ day, sets, gapG }) =>
      `${day === null ? '今天练了 ' : `今天练了${day} · `}${String(sets)} 组 · 还差 ${String(gapG)} g 蛋白质`,
    plateauTitle: ({ exercise, weeks }) => `${exercise} ${String(weeks)} 周没涨`,
    plateauBody: '看看为什么，以及下一步怎么练',
    weeklyTitle: '上周总结',
    weeklyBody: ({ workouts, sets, onTargetDays, loggedDays }) =>
      [
        `练了 ${String(workouts)} 次 · ${String(sets)} 组`,
        onTargetDays === null ? null : `饮食达标 ${String(onTargetDays)}/${String(loggedDays)} 天`,
      ]
        .filter((part) => part !== null)
        .join(' · '),
  },
  en: {
    proteinNudgeTitle: 'Close the protein gap before bed',
    proteinNudgeBody: ({ day, sets, gapG }) =>
      `${day === null ? '' : `Trained ${day} today · `}${String(sets)} working sets${day === null ? ' today' : ''} · ${String(gapG)} g protein to go`,
    plateauTitle: ({ exercise, weeks }) => `${exercise}: no record for ${String(weeks)} weeks`,
    plateauBody: 'See why, and what to try next',
    weeklyTitle: 'Your week in review',
    weeklyBody: ({ workouts, sets, onTargetDays, loggedDays }) =>
      [
        `${String(workouts)} ${workouts === 1 ? 'workout' : 'workouts'} · ${String(sets)} sets`,
        onTargetDays === null
          ? null
          : `on target ${String(onTargetDays)} of ${String(loggedDays)} days`,
      ]
        .filter((part) => part !== null)
        .join(' · '),
  },
}
