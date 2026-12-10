import type { PlateauAnalysis } from './schemas/plateau-analysis.ts'
import type { MealType } from './schemas/food.ts'
import type { WeeklyReport } from './schemas/weekly-summary.ts'

// The bilingual content of the sample data a stranger can load on an empty
// device (M7-01, apps/web/src/features/demo): the foods a sample day is drawn
// from, with typical figures for the portion, and the stored wording of the
// sample's weekly report and plateau analysis.

interface SampleFood {
  zh: string
  en: string
  grams: number
  proteinG: number
  kcal: number
}

const food = (
  zh: string,
  en: string,
  grams: number,
  proteinG: number,
  kcal: number,
): SampleFood => ({
  zh,
  en,
  grams,
  proteinG,
  kcal,
})

// A day's meals are drawn from these, at the local minute given.
export const SAMPLE_MENU: Readonly<
  Record<MealType, { at: number; options: readonly (readonly SampleFood[])[] }>
> = {
  breakfast: {
    at: 8 * 60,
    options: [
      [
        food('印度煎饼配豆咖喱', 'Roti canai with dhal', 180, 10, 420),
        food('拉茶', 'Teh tarik', 250, 4, 150),
      ],
      [food('燕麦牛奶香蕉', 'Oats with milk and banana', 380, 20, 480)],
      [food('三个鸡蛋配吐司', 'Three eggs on toast', 260, 26, 470)],
    ],
  },
  lunch: {
    at: 12 * 60 + 45,
    options: [
      [food('海南鸡饭', 'Chicken rice', 420, 34, 720)],
      [food('椰浆饭配炸鸡', 'Nasi lemak with fried chicken', 450, 36, 860)],
      [food('经济饭（鸡肉、煎蛋、青菜）', 'Mixed rice with chicken, egg and greens', 480, 38, 780)],
    ],
  },
  dinner: {
    at: 20 * 60 + 30,
    options: [
      [food('烤鸡胸饭', 'Grilled chicken breast with rice', 460, 52, 720)],
      [food('牛肉粿条汤', 'Beef kway teow soup', 560, 36, 620)],
      [food('姜葱鱼片饭', 'Ginger fish slices with rice', 480, 40, 680)],
    ],
  },
  snack: {
    at: 16 * 60,
    options: [
      [food('乳清蛋白奶昔', 'Whey protein shake with milk', 330, 36, 290)],
      [food('希腊酸奶配燕麦', 'Greek yoghurt with oats', 240, 20, 260)],
      [food('花生酱三明治', 'Peanut butter sandwich', 120, 14, 380)],
    ],
  },
}

// The stored wording of last week's report and the bench press analysis, with
// every number a `{fact}` reference that the screens fill from the snapshot.
export const SAMPLE_REPORT: WeeklyReport = {
  zh: {
    summary:
      '上周练了 {workouts} 次，共 {sets_done} 组。蛋白质平均每天 {protein_avg}，{protein_days_met} 天达到 {protein_target} 的目标。体重变化 {weight_change}，在增肌期每周 {target_rate_min_pct} 到 {target_rate_max_pct} 的范围内。',
    next: '卧推已经停了几周，这周按停滞卡片的建议给胸部多加几组。',
  },
  en: {
    summary:
      'You trained {workouts} times last week, {sets_done} sets in all. Protein averaged {protein_avg} a day and met the {protein_target} target on {protein_days_met} days. Body weight changed by {weight_change}, inside the bulking range of {target_rate_min_pct} to {target_rate_max_pct} a week.',
    next: 'The bench press has been flat for weeks: add the chest sets the plateau card suggests this week.',
  },
}

export const SAMPLE_PLATEAU_ANALYSIS: PlateauAnalysis = {
  zh: {
    why: '最好的一次是 {best_set_weight} × {best_set_reps}，之后 {workouts_since} 次都没超过。这段时间胸部每周只有 {sets_week_chest} 组，低于 {zone_target_min} 组的增长区间；蛋白质和体重都在正轨上，所以多半是训练量不够。',
    next: '每周给胸部加 {add_sets} 组，比如在 B 天加一个推胸动作。',
  },
  en: {
    why: 'Your best was {best_set_weight} × {best_set_reps}, and {workouts_since} workouts since have not beaten it. Chest got only {sets_week_chest} sets a week in that time, under the {zone_target_min}-set growth range; protein and body weight are on track, so volume is the likely cause.',
    next: 'Add {add_sets} chest sets a week, for example one more press on day B.',
  },
}
