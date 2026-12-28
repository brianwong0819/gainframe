import { domainConfig } from '../config.ts'
import type { BuiltInExercise } from '../schemas/exercise.ts'
import type { Locale } from '../schemas/notification.ts'
import type { Fact, FactUnit, PlateauSnapshot } from '../schemas/plateau-analysis.ts'
import type { Phase } from '../schemas/profile.ts'
import { type DailyWeight, targetRate } from './body-weight.ts'
import { weightRate } from './energy-calibration.ts'
import { intakeCheck, loggedDaysFact, NO_TARGETS } from './food-check.ts'
import type { MealDay } from './full-days.ts'
import { muscleZone, TRAINED_MUSCLES } from './muscle-volume.ts'
import type { NutritionTotals } from './nutrition.ts'
import type { PlateauVerdict } from './plateau.ts'
import { fromKg } from './weight-unit.ts'

const round = (value: number, digits = 1) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/**
 * What the plateau analysis (M5-05) is written from: the plateau, the rule's
 * suggestion, the weekly sets of every group trained in the plateau's span,
 * and the body weight trend and food log of the same span. Weights are in
 * the exercise's unit. `foodDays` holds one entry per day of the span, judged as
 * the protein card judges them (`intakeCheck`); `targets` are the daily food
 * targets, null when the user set none.
 */
export function plateauSnapshot(input: {
  exercise: Pick<BuiltInExercise, 'id' | 'muscle'>
  verdict: PlateauVerdict
  weights: readonly DailyWeight[]
  foodDays: readonly (NutritionTotals & MealDay)[]
  targets: { proteinG: number; kcal: number } | null
  phase: Phase | null
}): PlateauSnapshot {
  const { verdict, exercise } = input
  const { plateau, advice, unit, bodyweight, volume } = verdict
  const facts: Record<string, Fact> = {}
  const add = (name: string, value: number, factUnit: FactUnit) => {
    facts[name] = { value, unit: factUnit }
  }
  const weight = (name: string, kg: number) => {
    add(name, round(fromKg(kg, unit)), unit)
  }

  const { best } = plateau
  if (bodyweight) add('best_reps', best.value, 'reps')
  else weight('best_e1rm', best.value)
  if (best.set.weightKg > 0) weight('best_set_weight', best.set.weightKg)
  add('best_set_reps', best.set.reps, 'reps')
  add('weeks_flat', Math.floor(plateau.days / 7), 'weeks')
  add('days_flat', plateau.days, 'days')
  add('workouts_since', plateau.workoutsSince, 'workouts')

  const weeks = plateau.days / 7
  const muscle = exercise.muscle === 'full_body' ? null : exercise.muscle
  const zones: PlateauSnapshot['zones'] = {}
  for (const group of TRAINED_MUSCLES) {
    const { sets, directSets } = volume[group]
    if (sets === 0) continue
    const weekly = round(sets / weeks)
    add(`sets_week_${group}`, weekly, 'sets')
    const zone = muscleZone(weekly, directSets > 0)
    if (zone !== 'none') zones[group] = zone
  }
  const { zones: limits } = domainConfig.muscleVolume
  add('zone_target_min', limits.target, 'sets')
  add('zone_high', limits.high, 'sets')

  switch (advice.kind) {
    case 'moreSets':
      add('add_sets', advice.addSets, 'sets')
      break
    case 'lighterWeek':
      add('lighter_share', round(advice.share * 100, 0), 'pct')
      break
    case 'dropLoad':
      weight('drop_from', advice.fromKg)
      weight('drop_to', advice.toKg)
      add('reps_min', advice.repsMin, 'reps')
      break
    case 'harder':
      break
  }

  const rate = weightRate(input.weights.filter(({ localDate }) => localDate > plateau.flatSince))
  if (rate !== null) {
    add('weight_change_week', round(rate.kgPerWeek, 2), 'kgDelta')
    add('weight_change_pct_week', round(rate.pctPerWeek, 2), 'pctDelta')
  }
  const target = targetRate(input.phase)
  add('target_rate_min_pct', target.min, 'pctDelta')
  add('target_rate_max_pct', target.max, 'pctDelta')

  const check = intakeCheck(input.foodDays, input.targets ?? NO_TARGETS)
  const { averageProteinG, kcalVsTarget } = check.full
  add('logged_days', loggedDaysFact(check), 'days')
  if (averageProteinG !== null) add('protein_avg', round(averageProteinG, 0), 'g')
  if (input.targets !== null && check.proteinDays > 0) {
    add('protein_target', round(input.targets.proteinG, 0), 'g')
    add('protein_days_met', check.proteinMetDays, 'days')
    if (averageProteinG !== null) add('kcal_vs_target', round(kcalVsTarget, 0), 'kcalDelta')
  }

  return {
    exerciseId: exercise.id,
    bestDate: best.localDate,
    measure: bodyweight ? 'reps' : 'e1rm',
    advice: advice.kind,
    adviceReason: advice.kind === 'lighterWeek' ? advice.reason : null,
    muscle,
    zones,
    phase: input.phase,
    facts,
  }
}

const UNIT_WORDS: Record<Locale, Record<FactUnit, (value: number) => string>> = {
  zh: {
    kg: () => ' kg',
    lb: () => ' lb',
    reps: () => ' 次',
    sets: () => ' 组',
    weeks: () => ' 周',
    workouts: () => ' 次训练',
    days: () => ' 天',
    g: () => ' g',
    kcal: () => ' kcal',
    records: () => ' 项纪录',
    pct: () => '%',
    kcalDelta: () => ' kcal',
    kgDelta: () => ' kg',
    cmDelta: () => ' cm',
    pctDelta: () => '%',
  },
  en: {
    kg: () => ' kg',
    lb: () => ' lb',
    reps: (value) => (value === 1 ? ' rep' : ' reps'),
    sets: (value) => (value === 1 ? ' set' : ' sets'),
    weeks: (value) => (value === 1 ? ' week' : ' weeks'),
    workouts: (value) => (value === 1 ? ' workout' : ' workouts'),
    days: (value) => (value === 1 ? ' day' : ' days'),
    g: () => ' g',
    kcal: () => ' kcal',
    records: (value) => (value === 1 ? ' record' : ' records'),
    pct: () => '%',
    kcalDelta: () => ' kcal',
    kgDelta: () => ' kg',
    cmDelta: () => ' cm',
    pctDelta: () => '%',
  },
}

const SIGNED: ReadonlySet<FactUnit> = new Set(['kcalDelta', 'kgDelta', 'cmDelta', 'pctDelta'])

// Units written as a word in en, not as a symbol.
const EN_NOUNS: ReadonlySet<FactUnit> = new Set([
  'reps',
  'sets',
  'weeks',
  'workouts',
  'days',
  'records',
])

// The noun after a zh measure word: "次训练" is 次 and 训练.
const ZH_NOUNS: Partial<Record<FactUnit, string>> = { workouts: '训练', records: '纪录' }

// How a zh text may write out a unit the app shows as a symbol.
const ZH_SYMBOLS: Partial<Record<FactUnit, string>> = {
  kg: 'kg|公斤|千克',
  kgDelta: 'kg|公斤|千克',
  cmDelta: 'cm|厘米|公分',
  g: 'g|克',
}

// "1 workouts", left where the text holds the plural itself.
const ONE_PLURAL =
  /(?<![\d.])1 ((?:logged|training|trained|rest) )?(rep|set|week|workout|day|record)s\b/g

/**
 * The unit to write after a value, without what the words around the
 * reference already say: a model writes "训练{workouts}", "{sets_done} sets",
 * "{trained_days} training days" or "{trained_days} of the days you trained"
 * however it is told not to.
 */
function unitInText({ value, unit }: Fact, before: string, after: string, locale: Locale): string {
  const full = UNIT_WORDS[locale][unit](value)
  const word = full.trim()
  if (locale === 'en' && EN_NOUNS.has(unit)) {
    const plural = value === 1 ? `${word}s?` : word
    const kind = '(?:(?:logged|training|trained|rest)\\s+)?'
    const said = new RegExp(`^\\s+${kind}${plural}\\b`, 'i')
    const partOf = new RegExp(`^\\s+of\\s+(?:the|those|your)\\s+${kind}${unit}\\b`, 'i')
    return said.test(after) || partOf.test(after) ? '' : full
  }
  if (locale === 'zh' && /\p{Script=Han}/u.test(word)) {
    const noun = ZH_NOUNS[unit] ?? ''
    const measure = word.slice(0, word.length - noun.length)
    const rest = after.trimStart()
    if (rest.startsWith(measure)) return rest === after ? ' ' : ''
    const named =
      noun !== '' &&
      (rest.startsWith(noun) || new RegExp(`${noun}(?!日)[^\\d，。；、{}]{0,3}$`).test(before))
    return named ? ` ${measure}` : full
  }
  const names = locale === 'zh' ? (ZH_SYMBOLS[unit] ?? word) : word
  return new RegExp(`^\\s*(?:${names})(?![a-z])`, 'i').test(after) ? '' : full
}

/**
 * A text of the analysis with each `{name}` replaced by its fact, "70 kg",
 * "3.5 组" or "+0.2 kg", with zh spacing around the figure; null when it
 * refers to a fact the snapshot does not have.
 */
export function fillFacts(
  text: string,
  facts: Readonly<Record<string, Fact>>,
  locale: Locale,
): string | null {
  const reference = /\{([^{}]*)\}/g
  const names = [...text.matchAll(reference)].map(([, name = '']) => name)
  if (!names.every((name) => Object.hasOwn(facts, name))) return null
  const filledText = text.replace(reference, (match, name: string, at: number) => {
    const fact = facts[name]
    if (fact === undefined) return match
    const before = text.slice(0, at)
    const after = text.slice(at + match.length)
    const sign = SIGNED.has(fact.unit) && fact.value > 0 ? '+' : ''
    const filled = `${sign}${String(fact.value)}${unitInText(fact, before, after, locale)}`
    const spaceBefore = /\p{Script=Han}$/u.test(before) ? ' ' : ''
    const spaceAfter = /[a-z\d%]$/i.test(filled) && /^\p{Script=Han}/u.test(after) ? ' ' : ''
    return `${spaceBefore}${filled}${spaceAfter}`
  })
  return locale === 'en' ? filledText.replace(ONE_PLURAL, '1 $1$2') : filledText
}
