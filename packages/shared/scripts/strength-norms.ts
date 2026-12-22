import { createReadStream, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createInterface } from 'node:readline'

import { domainConfig } from '../src/config.ts'
import type { Sex } from '../src/schemas/profile.ts'
import {
  ageBands,
  cellOf,
  entryReader,
  lifts,
  mergeBest,
  mergeSmallBands,
  percentiles,
  quantilesOf,
  weightBandIndex,
  weightEdges,
  type Lift,
} from './norms-table.ts'

// Writes src/strength-norms.ts, the percentile table behind the strength
// standing (ADR-0006), from an OpenPowerlifting snapshot. Run by hand:
//   1. download https://openpowerlifting.gitlab.io/opl-csv/files/openpowerlifting-latest.zip
//      (about 170 MB) and unzip it outside the repository (840 MB, never committed);
//   2. node packages/shared/scripts/strength-norms.ts <path to openpowerlifting-YYYY-MM-DD-*.csv>
// A lifter counts once in a cell, with the best multiple of body weight.

// The check that the derivation is right: the 90th percentile of men aged 18
// to 35 in van den Hoek et al. 2024 (https://ro.ecu.edu.au/ecuworks2022-2026/4617),
// as multiples of body weight, and how far ours may be from it.
const publishedP90: Readonly<Record<Lift, number>> = { squat: 2.83, bench: 1.95, deadlift: 3.25 }
const tolerance = 0.05

const sexes: readonly Sex[] = ['male', 'female']

const file = process.argv[2]
const snapshot = /(\d{4}-\d{2}-\d{2})[^/\\]*\.csv$/.exec(file ?? '')?.[1]
if (file === undefined || snapshot === undefined) {
  throw new Error('Usage: node strength-norms.ts <openpowerlifting-YYYY-MM-DD-*.csv>')
}

// Best multiple of body weight by lifter, per sex, lift, age band and weight band.
const groups = sexes.flatMap((sex) =>
  lifts.map((lift) => ({
    sex,
    lift,
    ages: ageBands.map((age) => ({
      ...age,
      bands: [...weightEdges[sex], null].map((toKg) => ({ toKg, best: new Map<string, number>() })),
    })),
  })),
)

let entries = 0
let read: ReturnType<typeof entryReader> | null = null
for await (const line of createInterface({ input: createReadStream(file) })) {
  if (read === null) {
    read = entryReader(line)
    continue
  }
  const entry = read(line)
  if (entry === null) continue
  const ageIndex = ageBands.findIndex(({ from, to }) => entry.age >= from && entry.age <= to)
  if (ageIndex < 0) continue
  const bandIndex = weightBandIndex(weightEdges[entry.sex], entry.bodyWeightKg)
  let counted = false
  for (const { sex, lift, ages } of groups) {
    // A failed lift is empty or negative.
    if (sex !== entry.sex || entry.bestKg[lift] <= 0) continue
    const best = ages[ageIndex]?.bands[bandIndex]?.best
    if (best === undefined) throw new Error('Band out of range')
    const times = entry.bestKg[lift] / entry.bodyWeightKg
    if (times > (best.get(entry.name) ?? 0)) best.set(entry.name, times)
    counted = true
  }
  if (counted) entries += 1
}

const checks = groups
  .filter(({ sex }) => sex === 'male')
  .map(({ lift, ages }) => {
    const everyone = (ages.find(({ from }) => from === 18)?.bands ?? [])
      .map(({ best }) => best)
      .reduce(mergeBest)
    const [ours = 0] = quantilesOf(everyone, [90])
    const published = publishedP90[lift]
    if (Math.abs(ours / published - 1) > tolerance) {
      throw new Error(`${lift}: P90 is ${ours.toFixed(2)}, published ${published.toFixed(2)}`)
    }
    return `${lift} ${ours.toFixed(2)} (${published.toFixed(2)})`
  })

const cellsOf = (sex: Sex, lift: Lift) =>
  groups
    .filter((group) => group.sex === sex && group.lift === lift)
    .flatMap(({ ages }) => ages)
    .map(({ from, to, bands }) => ({
      from,
      to,
      bands: mergeSmallBands(bands, domainConfig.strengthNormsMinCell).map(cellOf),
    }))
    .filter(({ bands }) => bands.length > 0)

// One band a line: Prettier would put each on five and double the file.
const source = sexes
  .map((sex) => {
    const byLift = lifts.map((lift) => {
      const ages = cellsOf(sex, lift).map(({ from, to, bands }) => {
        const rows = bands.map(
          ({ toKg, lifters, pct }) =>
            `{ toKg: ${String(toKg)}, lifters: ${String(lifters)}, pct: [${pct.join(', ')}] },\n`,
        )
        return `{ from: ${String(from)}, to: ${String(to)}, bands: [\n${rows.join('')}] },\n`
      })
      return `${lift}: [\n${ages.join('')}],\n`
    })
    return `${sex}: {\n${byLift.join('')}},\n`
  })
  .join('')

writeFileSync(
  path.join(import.meta.dirname, '../src/strength-norms.ts'),
  `// Written by scripts/strength-norms.ts; do not edit. Data from the
// OpenPowerlifting project, https://www.openpowerlifting.org (public domain).
//
// Sex, lift, age band, then body-weight bands up to \`toKg\` (null: no upper
// edge). \`pct\` holds the lift in hundredths of body weight at each of
// \`percentiles\`, over raw, drug-tested lifters counted once each.
//
// Check, men aged 18 to 35, 90th percentile in multiples of body weight,
// ours (van den Hoek et al. 2024): ${checks.join(', ')}.
// prettier-ignore
export const strengthNorms = {
snapshot: '${snapshot}',
entries: ${String(entries)},
percentiles: [${percentiles.join(', ')}],
cells: {
${source}},
}
`,
)
