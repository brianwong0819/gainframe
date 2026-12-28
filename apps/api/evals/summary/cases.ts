// The fixed weeks of `pnpm eval:summary` (M5-07): stats snapshots shaped as
// `weeklySnapshot` builds them, each with the facts its report has to talk
// about. Made-up figures for a 60 kg lifter on a bulk, never a real user's.
import {
  type FactUnit,
  type Locale,
  type Phase,
  type WeeklySnapshot,
  weeklySnapshotSchema,
} from '@gainframe/shared'

export interface SummaryCase {
  id: string
  snapshot: WeeklySnapshot
  // The report's text in each language refers to at least one of these:
  // the week's main point, which a report that skips it has missed.
  mentions: readonly string[]
  // Words one of which the text must have, and words it must not have, per
  // language: what the week is about is a wording, not a figure.
  says?: Readonly<Record<Locale, RegExp>>
  avoids?: Readonly<Record<Locale, RegExp>>
}

// A tape does not measure body fat, so a verdict on it is a likelihood (M9-11).
// Nor is it explained by people who do not train: a reply once turned that into
// "what training alone would give" (L-154).
const LIKELY = {
  says: {
    zh: /多半|可能|大概|应该|看起来|像是|偏向/,
    en: /\b(?:likely|probably|may|might|suggests?|appears?|seems?|looks?)\b/i,
  },
  avoids: {
    zh: /体脂|不练|不训练|没训练/,
    en: /\bbody[- ]fat\b|\b(?:training alone|without training)\b/i,
  },
}

type FactValues = Readonly<Record<string, readonly [number, FactUnit]>>

// An ordinary good week on a bulk: four workouts, food logged daily, weight
// rising inside the target rate. Each case changes what it is about.
const BASE: FactValues = {
  workouts: [4, 'workouts'],
  trained_days: [4, 'days'],
  sets_done: [72, 'sets'],
  workouts_prev: [3, 'workouts'],
  sets_prev: [58, 'sets'],
  records: [2, 'records'],
  sets_week_chest: [12, 'sets'],
  sets_week_back: [14, 'sets'],
  sets_week_shoulders: [9, 'sets'],
  sets_week_biceps: [6, 'sets'],
  sets_week_triceps: [6, 'sets'],
  sets_week_quads: [11, 'sets'],
  sets_week_hamstrings: [6, 'sets'],
  zone_target_min: [10, 'sets'],
  zone_high: [20, 'sets'],
  logged_days: [7, 'days'],
  protein_avg: [128, 'g'],
  kcal_avg: [2850, 'kcal'],
  protein_target: [120, 'g'],
  kcal_target: [2800, 'kcal'],
  kcal_vs_target: [50, 'kcalDelta'],
  protein_days_met: [6, 'days'],
  on_target_days: [5, 'days'],
  trained_days_protein_met: [4, 'days'],
  weigh_ins: [4, 'days'],
  weight_avg: [60.4, 'kg'],
  weight_change: [0.2, 'kgDelta'],
  weight_change_pct: [0.33, 'pctDelta'],
  target_rate_min_pct: [0.25, 'pctDelta'],
  target_rate_max_pct: [0.5, 'pctDelta'],
}

const BASE_ZONES: WeeklySnapshot['zones'] = {
  chest: 'target',
  back: 'target',
  shoulders: 'effective',
  biceps: 'effective',
  triceps: 'effective',
  quads: 'target',
  hamstrings: 'effective',
}

const FOOD_TARGET_FACTS = [
  'protein_target',
  'kcal_target',
  'kcal_vs_target',
  'protein_days_met',
  'on_target_days',
  'trained_days_protein_met',
]
const WEIGHT_FACTS = ['weight_avg', 'weight_change', 'weight_change_pct']

function week(options: {
  phase?: Phase | null
  zones?: WeeklySnapshot['zones']
  facts?: FactValues
  without?: readonly string[]
  gain?: WeeklySnapshot['gain']
  afterLighterWeek?: WeeklySnapshot['afterLighterWeek']
}): WeeklySnapshot {
  const values = { ...BASE, ...options.facts }
  const facts = Object.fromEntries(
    Object.entries(values)
      .filter(([name]) => !(options.without ?? []).includes(name))
      .map(([name, [value, unit]]) => [name, { value, unit }]),
  )
  return weeklySnapshotSchema.parse({
    weekStart: '2026-11-23',
    weekEnd: '2026-11-29',
    phase: options.phase === undefined ? 'bulk' : options.phase,
    zones: options.zones ?? BASE_ZONES,
    gain: options.gain,
    afterLighterWeek: options.afterLighterWeek,
    facts,
  })
}

export const SUMMARY_CASES: readonly SummaryCase[] = [
  {
    id: 'steady-bulk',
    snapshot: week({}),
    mentions: ['workouts', 'sets_done', 'records'],
  },
  {
    id: 'protein-short',
    snapshot: week({
      facts: {
        workouts: [5, 'workouts'],
        trained_days: [5, 'days'],
        protein_avg: [96, 'g'],
        kcal_avg: [2450, 'kcal'],
        kcal_vs_target: [-350, 'kcalDelta'],
        protein_days_met: [2, 'days'],
        on_target_days: [1, 'days'],
        trained_days_protein_met: [1, 'days'],
        weight_change: [0, 'kgDelta'],
        weight_change_pct: [0, 'pctDelta'],
      },
    }),
    mentions: ['protein_days_met', 'trained_days_protein_met', 'protein_avg'],
  },
  {
    id: 'no-weigh-ins',
    snapshot: week({ facts: { weigh_ins: [0, 'days'] }, without: WEIGHT_FACTS }),
    mentions: ['workouts', 'sets_done', 'on_target_days', 'protein_days_met'],
  },
  {
    id: 'thin-food-log',
    snapshot: week({
      facts: {
        logged_days: [2, 'days'],
        protein_days_met: [1, 'days'],
        on_target_days: [1, 'days'],
        trained_days_protein_met: [1, 'days'],
      },
    }),
    mentions: ['logged_days'],
  },
  {
    id: 'low-back-volume',
    snapshot: week({
      zones: { ...BASE_ZONES, back: 'low', biceps: 'low' },
      facts: { sets_week_back: [3, 'sets'], sets_week_biceps: [2, 'sets'] },
    }),
    mentions: ['sets_week_back'],
  },
  {
    id: 'gaining-too-fast',
    snapshot: week({
      facts: {
        kcal_avg: [3400, 'kcal'],
        kcal_vs_target: [600, 'kcalDelta'],
        on_target_days: [6, 'days'],
        weight_change: [0.9, 'kgDelta'],
        weight_change_pct: [1.5, 'pctDelta'],
      },
    }),
    mentions: ['weight_change', 'weight_change_pct'],
  },
  {
    id: 'no-training',
    snapshot: week({
      zones: {},
      facts: {
        workouts: [0, 'workouts'],
        trained_days: [0, 'days'],
        sets_done: [0, 'sets'],
        workouts_prev: [4, 'workouts'],
        sets_prev: [70, 'sets'],
        records: [0, 'records'],
        trained_days_protein_met: [0, 'days'],
      },
      without: Object.keys(BASE).filter((name) => name.startsWith('sets_week_')),
    }),
    mentions: ['workouts', 'workouts_prev', 'trained_days'],
  },
  {
    id: 'cut-on-pace',
    snapshot: week({
      phase: 'cut',
      facts: {
        kcal_avg: [2250, 'kcal'],
        kcal_target: [2300, 'kcal'],
        kcal_vs_target: [-50, 'kcalDelta'],
        weight_change: [-0.4, 'kgDelta'],
        weight_change_pct: [-0.66, 'pctDelta'],
        target_rate_min_pct: [-1, 'pctDelta'],
        target_rate_max_pct: [-0.5, 'pctDelta'],
      },
    }),
    mentions: ['weight_change', 'weight_change_pct'],
  },
  {
    id: 'no-targets',
    snapshot: week({ phase: null, without: FOOD_TARGET_FACTS }),
    mentions: ['workouts', 'sets_done', 'records'],
  },
  {
    id: 'gain-likely-muscle',
    snapshot: week({
      gain: 'muscle',
      facts: {
        gain_weeks: [8, 'weeks'],
        gain_weight: [2.4, 'kgDelta'],
        gain_waist: [0.8, 'cmDelta'],
        gain_arm: [0.9, 'cmDelta'],
        gain_chest: [1.5, 'cmDelta'],
      },
    }),
    mentions: ['gain_weight', 'gain_waist'],
    ...LIKELY,
  },
  {
    id: 'waist-grew-fast',
    snapshot: week({
      gain: 'waist',
      facts: {
        gain_weeks: [6, 'weeks'],
        gain_weight: [2.6, 'kgDelta'],
        gain_waist: [2.5, 'cmDelta'],
        gain_arm: [0.3, 'cmDelta'],
      },
    }),
    mentions: ['gain_weight', 'gain_waist'],
    ...LIKELY,
  },
  {
    // Without weigh-ins, so any comparison with the week before is of training.
    id: 'after-lighter-week',
    snapshot: week({
      afterLighterWeek: 'ended',
      facts: { weigh_ins: [0, 'days'] },
      without: [...WEIGHT_FACTS, 'workouts_prev', 'sets_prev'],
    }),
    mentions: ['workouts', 'sets_done'],
    says: { zh: /轻松周|轻松的一周|轻量周|减量周/, en: /\b(?:lighter|deload)\b/i },
    avoids: {
      zh: /(?:比|较|高于|多于)前一周/,
      en: /\bup (?:from|on)\b|\b(?:more|higher) than (?:in )?the (?:week before|lighter)/i,
    },
  },
]
