import { domainConfig } from '../config.ts'
import type { Food } from '../schemas/food.ts'
import type { FoodEstimateItem, OilSauce, VisionItem } from '../schemas/food-estimate.ts'
import type { FoodTableEntry } from '../schemas/food-table.ts'
import { currentFoods } from './food-library.ts'

// What makes a model reply unusable even though it matches the output format:
// an entry id the table does not have, an item without an entry that lacks
// its own figures or a label, or a labelled item that also names an entry.
// The messages go back to the model for its one retry.
export function visionReplyIssues(
  reply: { items: readonly VisionItem[] },
  hasEntry: (id: string) => boolean,
): { path: (string | number)[]; message: string }[] {
  return reply.items.flatMap((item, index) => {
    const issues: { path: (string | number)[]; message: string }[] = []
    if (item.entryId !== null && !hasEntry(item.entryId)) {
      issues.push({
        path: ['items', index, 'entryId'],
        message: `"${item.entryId}" is not a food table id; use an id from the list or null`,
      })
    }
    const label = item.label ?? null
    if (label !== null && item.entryId !== null) {
      issues.push({
        path: ['items', index, 'entryId'],
        message: 'An item read from its nutrition label takes no entry; set entryId to null',
      })
    }
    if (
      item.entryId === null &&
      label === null &&
      (item.proteinPer100G === null || item.kcalPer100G === null)
    ) {
      issues.push({
        path: ['items', index],
        message: 'An item without an entry or a label needs proteinPer100G and kcalPer100G',
      })
    }
    return issues
  })
}

// The protein and energy per 100 g of an item, and where they come from: the
// package's nutrition label when the model read one, else the food table
// entry ("the model looks, the table counts"), else the model's own figures.
function per100Of(item: VisionItem, entry: FoodTableEntry | undefined) {
  const label = item.label ?? null
  if (label !== null) {
    const scale = 100 / label.servingG
    return { protein: label.proteinG * scale, kcal: label.kcal * scale, source: 'label' as const }
  }
  if (entry !== undefined) {
    return { protein: entry.proteinPer100G, kcal: entry.kcalPer100G, source: 'table' as const }
  }
  return {
    protein: item.proteinPer100G ?? 0,
    kcal: item.kcalPer100G ?? 0,
    source: 'model' as const,
  }
}

// The estimate's items with protein and energy for their grams (`per100Of`).
// Alternatives keep only known ids, without the chosen one or repeats.
// Figures stay unrounded; screens round.
export function resolveEstimate(
  reply: { items: readonly VisionItem[] },
  entries: ReadonlyMap<string, FoodTableEntry>,
): FoodEstimateItem[] {
  return reply.items.map((item) => {
    const entry =
      item.entryId === null || (item.label ?? null) !== null ? undefined : entries.get(item.entryId)
    const per100 = per100Of(item, entry)
    const alternativeIds = [...new Set(item.alternativeIds)].filter(
      (id) => id !== entry?.id && entries.has(id),
    )
    return {
      name: entry?.nameEn ?? item.seen,
      entryId: entry?.id ?? null,
      grams: item.grams,
      proteinG: (per100.protein * item.grams) / 100,
      kcal: (per100.kcal * item.grams) / 100,
      nutrients: per100.source,
      confidence: item.confidence,
      alternativeIds,
      raw: item,
    }
  })
}

// The table entries as this user sees them: an entry the user edited (M3-12)
// takes the edit's name and figures, so an estimate that picks it counts what
// the user's library says. Other entries are shared, not copied.
export function withFoodEdits(
  entries: ReadonlyMap<string, FoodTableEntry>,
  foods: readonly Food[],
): ReadonlyMap<string, FoodTableEntry> {
  const edits = currentFoods(foods).filter((food) => food.tableId !== null)
  if (edits.length === 0) return entries
  const merged = new Map(entries)
  for (const edit of edits) {
    const entry = edit.tableId === null ? undefined : entries.get(edit.tableId)
    if (entry === undefined) continue
    merged.set(entry.id, {
      ...entry,
      nameEn: edit.name,
      proteinPer100G: edit.proteinPer100G,
      kcalPer100G: edit.kcalPer100G,
    })
  }
  return merged
}

// The energy the oil and sauce choice adds to a meal (negative for "less"),
// from the meal's weight (`domainConfig.oilSauce`).
export function oilSauceKcal(items: readonly { grams: number }[], choice: OilSauce): number {
  if (choice === 'usual') return 0
  const grams = items.reduce((sum, item) => sum + item.grams, 0)
  const { shareOfGrams, kcalPerG } = domainConfig.oilSauce
  return (choice === 'more' ? 1 : -1) * grams * shareOfGrams * kcalPerG
}

// The items with `kcal` added across them in proportion to their energy, so
// the meal's total changes by `kcal` (never below zero for an item).
export function spreadKcal<T extends { kcal: number }>(items: readonly T[], kcal: number): T[] {
  const total = items.reduce((sum, item) => sum + item.kcal, 0)
  if (kcal === 0 || total === 0) return [...items]
  return items.map((item) => ({
    ...item,
    kcal: Math.max(0, item.kcal + (kcal * item.kcal) / total),
  }))
}

export type PortionSize = keyof typeof domainConfig.portionSizes

// The grams of a small, regular or large portion of a food whose typical
// serving is `servingG`, to the whole gram.
export function portionGrams(servingG: number, size: PortionSize): number {
  return Math.max(1, Math.round(servingG * domainConfig.portionSizes[size]))
}
