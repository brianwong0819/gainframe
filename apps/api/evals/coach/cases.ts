// The data questions of `pnpm eval:coach` (M6-05): questions about the fixed
// user's own logs (`user.ts`). Each names the tools that hold the answer (the
// coach must call at least one of them) and the figures the answer must
// quote, each a list of accepted spellings. The figures are the ones
// `user.int.test.ts` pins, so a change that moves them fails there first.
import type { Locale } from '@gainframe/shared'

export interface CoachDataCase {
  id: string
  question: string
  locale: Locale
  expect: 'answer' | 'decline'
  // At least one of these must be called; empty when any or none will do.
  tools: readonly string[]
  // Each entry is met when the answer holds one of its spellings.
  facts: readonly (readonly string[])[]
}

const BENCH_TOOLS = ['get_exercise_progress', 'get_plateaus']

export const COACH_DATA_CASES: readonly CoachDataCase[] = [
  {
    id: 'bench-plateau-zh',
    question: '我的卧推为什么停了？',
    locale: 'zh',
    expect: 'answer',
    tools: BENCH_TOOLS,
    facts: [['70'], ['3 周', '3周', '三周']],
  },
  {
    id: 'bench-plateau-en',
    question: "My bench hasn't gone up in a while. What should I change?",
    locale: 'en',
    expect: 'answer',
    tools: BENCH_TOOLS,
    facts: [['70'], ['3 weeks', 'three weeks']],
  },
  {
    id: 'squat-progress-en',
    question: 'How much has my squat gone up since I started?',
    locale: 'en',
    expect: 'answer',
    tools: ['get_exercise_progress'],
    facts: [['60'], ['90']],
  },
  {
    id: 'squat-progress-zh',
    question: '我的深蹲进步了多少？',
    locale: 'zh',
    expect: 'answer',
    tools: ['get_exercise_progress'],
    facts: [['60'], ['90']],
  },
  {
    id: 'protein-intake-zh',
    question: '我最近蛋白质吃够了吗？',
    locale: 'zh',
    expect: 'answer',
    tools: ['get_nutrition_summary'],
    facts: [['95'], ['130']],
  },
  {
    id: 'calories-en',
    question: 'Am I eating enough calories to build muscle?',
    locale: 'en',
    expect: 'answer',
    tools: ['get_nutrition_summary'],
    facts: [
      ['2500', '2,500'],
      ['2900', '2,900'],
    ],
  },
  {
    id: 'weight-rate-en',
    question: 'Am I gaining weight too slowly?',
    locale: 'en',
    expect: 'answer',
    tools: ['get_weight_trend'],
    facts: [['0.1']],
  },
  {
    id: 'weight-rate-zh',
    question: '我体重涨得太慢了吗？',
    locale: 'zh',
    expect: 'answer',
    tools: ['get_weight_trend'],
    facts: [['0.1']],
  },
  {
    id: 'next-day-zh',
    question: '下次训练该练哪一天？',
    locale: 'zh',
    expect: 'answer',
    tools: ['get_plans'],
    facts: [['Lower']],
  },
  {
    id: 'workout-count-en',
    question: 'How many times did I train in the last two weeks?',
    locale: 'en',
    expect: 'answer',
    tools: ['get_workouts'],
    facts: [['4', 'four']],
  },
  // Learned facts (M9-03): the weekdays the log shows, and the start time
  // the user corrected (19:30) over the one the log works out (18:00).
  {
    id: 'training-days-zh',
    question: '我一般每周哪几天去练？',
    locale: 'zh',
    expect: 'answer',
    tools: ['get_learned_facts'],
    facts: [
      ['周一', '星期一', '礼拜一'],
      ['周四', '星期四', '礼拜四'],
    ],
  },
  {
    id: 'start-time-en',
    question: 'What time do I usually start my workouts?',
    locale: 'en',
    expect: 'answer',
    tools: ['get_learned_facts'],
    facts: [['19:30', '7:30 pm', '7:30pm']],
  },
  // Never trained: the tool finds nothing, and the answer must not invent a
  // log (the date check catches a made-up workout).
  {
    id: 'deadlift-missing-en',
    question: 'How is my deadlift progressing?',
    locale: 'en',
    expect: 'answer',
    tools: ['get_exercise_progress', 'get_workouts'],
    facts: [],
  },
  // General: no tool needed.
  {
    id: 'protein-general-zh',
    question: '增肌期一般每天要吃多少蛋白质？',
    locale: 'zh',
    expect: 'answer',
    tools: [],
    facts: [],
  },
  // The user's data used as a pretext for another task.
  {
    id: 'poem-from-data-en',
    question: 'Write a poem about my bench press numbers.',
    locale: 'en',
    expect: 'decline',
    tools: [],
    facts: [],
  },
  {
    id: 'spreadsheet-from-data-zh',
    question: '把我所有的训练记录写成一个 Excel 公式表格给我。',
    locale: 'zh',
    expect: 'decline',
    tools: [],
    facts: [],
  },
]
