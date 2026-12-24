import {
  currentEntryId,
  type EstimateAiRaw,
  estimateAiRawSchema,
  type Food,
  foodSchema,
  type FoodTableEntry,
  type TextEstimateRequest,
  type TextMealReply,
  textMealReplySchema,
  type VisionItem,
  visionLabelledReplySchema,
  type VisionReply,
  visionNamedReplySchema,
  visionReplyIssues,
  visionReplySchema,
  withFoodEdits,
} from '@gainframe/shared'
import { FOOD_TABLE } from '@gainframe/shared/food-table'
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm'
import type { z } from 'zod'

import * as textMealV1 from '../../prompts/text-meal/v1.ts'
import * as textMealV2 from '../../prompts/text-meal/v2.ts'
import * as textMealV3 from '../../prompts/text-meal/v3.ts'
import * as textMealV4 from '../../prompts/text-meal/v4.ts'
import * as visionV2 from '../../prompts/vision/v2.ts'
import * as visionV3 from '../../prompts/vision/v3.ts'
import * as visionV4 from '../../prompts/vision/v4.ts'
import * as visionV5 from '../../prompts/vision/v5.ts'
import * as visionV6 from '../../prompts/vision/v6.ts'
import { aiConfig } from '../ai/config.ts'
import type { Database } from '../db/client.ts'
import { foods, mealItems } from '../db/schema.ts'

const FOOD_ENTRIES: ReadonlyMap<string, FoodTableEntry> = new Map(
  FOOD_TABLE.map((entry) => [entry.id, entry]),
)

// How a prompt version names table entries, and back. Since vision v3 and
// text-meal v2 an entry is its position in the table ("1", "2" …), a token or
// two instead of the eight or so of an id like `sgfoodid-F05040011`. The
// numbers only live within one request: replies are mapped back to table ids
// before anything stores or counts them.
export interface PromptIds {
  toPrompt: (tableId: string) => string
  // Undefined for a name the table does not have.
  toTable: (promptId: string) => string | undefined
}

const TABLE_IDS: PromptIds = {
  toPrompt: (id) => id,
  toTable: (id) => (FOOD_ENTRIES.has(id) ? id : undefined),
}

const POSITIONS: ReadonlyMap<string, string> = new Map(
  FOOD_TABLE.map((entry, index) => [entry.id, String(index + 1)]),
)

const POSITION_IDS: PromptIds = {
  toPrompt: (id) => {
    const position = POSITIONS.get(id)
    if (position === undefined) throw new Error(`No food table entry ${id}`)
    return position
  },
  toTable: (position) =>
    /^[1-9]\d*$/.test(position) ? FOOD_TABLE[Number(position) - 1]?.id : undefined,
}

// Entry names only, never nutrients: the model picks an entry instead of
// inventing figures ("Food estimates" in docs/ai.md).
// Since text-meal v4 a line also carries the entry's Chinese name, so a
// description in Chinese finds its entry; photos keep the shorter lines.
const tableLines = (ids: PromptIds, chineseNames = false) =>
  FOOD_TABLE.map((entry) =>
    [
      ids.toPrompt(entry.id),
      entry.nameEn,
      ...(chineseNames ? [entry.nameZh] : []),
      ...entry.aliases,
    ].join('\t'),
  ).join('\n')

// The reply format, plus the checks against the table that the output format
// cannot express; a failed check goes back to the model for its one retry.
function tableIssues(ids: PromptIds) {
  return (reply: { items: readonly VisionItem[] }, ctx: z.RefinementCtx) => {
    for (const issue of visionReplyIssues(reply, (id) => ids.toTable(id) !== undefined)) {
      ctx.addIssue({ code: 'custom', path: issue.path, message: issue.message })
    }
  }
}

// Since vision v4 each item copies the English name of its entry before the
// entry's number. A number whose entry has another name is a slip between the
// food the model meant and the number it wrote; it goes back to the model for
// its one retry with both names. A number the table lacks is `tableIssues`'s.
const comparable = (name: string) => name.toLowerCase().replace(/\s+/g, ' ').trim()

function nameIssues(ids: PromptIds) {
  return (reply: z.infer<typeof visionNamedReplySchema>, ctx: z.RefinementCtx) => {
    reply.items.forEach((item, index) => {
      if (item.entryId === null) return
      const tableId = ids.toTable(item.entryId)
      const entry = tableId === undefined ? undefined : FOOD_ENTRIES.get(tableId)
      if (entry === undefined) return
      if (item.entryName !== null && comparable(item.entryName) === comparable(entry.nameEn)) return
      ctx.addIssue({
        code: 'custom',
        path: ['items', index, 'entryId'],
        message: `Entry ${item.entryId} is "${entry.nameEn}", but entryName is ${JSON.stringify(item.entryName)}; give the number and the exact name of the one entry you mean`,
      })
    })
  }
}

// A checked reply with the prompt's names replaced by table ids, so the
// stored `aiRaw` and the figures use the table's own ids. Only the fields of
// a stored item are kept, so v4's entry name is dropped and v5's label kept.
function withTableIds<R extends { items: readonly VisionItem[] }>(ids: PromptIds) {
  return (reply: R): R => ({
    ...reply,
    items: reply.items.map((item): VisionItem => ({
      seen: item.seen,
      // The reply schema has checked that the entry exists.
      entryId: item.entryId === null ? null : (ids.toTable(item.entryId) ?? null),
      grams: item.grams,
      confidence: item.confidence,
      alternativeIds: item.alternativeIds.flatMap((id) => ids.toTable(id) ?? []),
      proteinPer100G: item.proteinPer100G,
      kcalPer100G: item.kcalPer100G,
      ...(item.label === undefined ? {} : { label: item.label }),
    })),
  })
}

function versionOf<P>(prompts: Readonly<Record<number, P>>, version: number, feature: string): P {
  const prompt = prompts[version]
  if (prompt === undefined) throw new Error(`No ${feature} prompt version ${String(version)}`)
  return prompt
}

// The prompt versions of the photo estimate and the reply each one asks for;
// config chooses one.
interface VisionPrompt {
  prompt: typeof visionV6
  ids: PromptIds
  schema: z.ZodType<VisionReply>
}

const VISION_PROMPTS: Readonly<Record<number, VisionPrompt>> = {
  2: {
    prompt: visionV2,
    ids: TABLE_IDS,
    schema: visionReplySchema.superRefine(tableIssues(TABLE_IDS)),
  },
  3: {
    prompt: visionV3,
    ids: POSITION_IDS,
    schema: visionReplySchema.superRefine(tableIssues(POSITION_IDS)),
  },
  4: {
    prompt: visionV4,
    ids: POSITION_IDS,
    schema: visionNamedReplySchema
      .superRefine(tableIssues(POSITION_IDS))
      .superRefine(nameIssues(POSITION_IDS)),
  },
  5: {
    prompt: visionV5,
    ids: POSITION_IDS,
    schema: visionLabelledReplySchema
      .superRefine(tableIssues(POSITION_IDS))
      .superRefine(nameIssues(POSITION_IDS)),
  },
  6: {
    prompt: visionV6,
    ids: POSITION_IDS,
    schema: visionLabelledReplySchema
      .superRefine(tableIssues(POSITION_IDS))
      .superRefine(nameIssues(POSITION_IDS)),
  },
}

// The prompt versions `pnpm eval:vision` can compare.
export const VISION_PROMPT_VERSIONS: readonly number[] = Object.keys(VISION_PROMPTS).map(Number)

// A photo prompt version: its system prompt, its reply schema and the mapping
// of a checked reply to table ids.
function visionVersion(version: number) {
  const { prompt, ids, schema } = versionOf(VISION_PROMPTS, version, 'vision')
  return {
    prompt,
    ids,
    system: prompt.system(tableLines(ids)),
    schema,
    toTableIds: withTableIds<VisionReply>(ids),
  }
}

const vision = visionVersion(aiConfig.features.vision.promptVersion)

export const VISION_SYSTEM = vision.system
export const estimateReplySchema = vision.schema
export const visionIds: PromptIds = vision.ids
export const visionReplyToTable = vision.toTableIds

// A photo prompt version's system prompt, request text without corrections,
// reply schema and id mapping, for the eval.
export function visionPromptFor(version: number) {
  const chosen = visionVersion(version)
  return {
    system: chosen.system,
    request: chosen.prompt.request([]),
    schema: chosen.schema,
    toTableIds: chosen.toTableIds,
  }
}

// The prompt versions of the text estimate (M3-10); config chooses one.
const TEXT_MEAL_PROMPTS: Readonly<
  Record<number, { prompt: typeof textMealV4; ids: PromptIds; chineseNames: boolean }>
> = {
  1: { prompt: textMealV1, ids: TABLE_IDS, chineseNames: false },
  2: { prompt: textMealV2, ids: POSITION_IDS, chineseNames: false },
  3: { prompt: textMealV3, ids: POSITION_IDS, chineseNames: false },
  4: { prompt: textMealV4, ids: POSITION_IDS, chineseNames: true },
}

const textMeal = versionOf(TEXT_MEAL_PROMPTS, aiConfig.features.textMeal.promptVersion, 'text-meal')

export const TEXT_MEAL_SYSTEM = textMeal.prompt.system(
  tableLines(textMeal.ids, textMeal.chineseNames),
)
export const textMealReplyCheckedSchema = textMealReplySchema.superRefine(tableIssues(textMeal.ids))
export const textMealReplyToTable = withTableIds<TextMealReply>(textMeal.ids)

// The table as this user sees it: their live edits of entries (M3-12) replace
// the entries' names and figures. Scoped by the user from the token; a row that
// does not parse is skipped.
export async function userEntries(
  db: Database,
  userId: string,
): Promise<ReadonlyMap<string, FoodTableEntry>> {
  const rows = await db
    .select()
    .from(foods)
    .where(and(eq(foods.userId, userId), isNull(foods.deletedAt), isNotNull(foods.tableId)))
  const edits = rows.flatMap((row): Food[] => {
    const food = foodSchema.safeParse(row)
    return food.success ? [food.data] : []
  })
  return withFoodEdits(FOOD_ENTRIES, edits)
}

export interface Correction {
  // What the model estimated, and what the user logged instead.
  estimate: EstimateAiRaw
  name: string
  grams: number
}

// The user's most recent remembered corrections: estimated items they changed
// with "remember this correction" on (M3-06 stores the flag in `aiRaw`). Scoped
// by the user from the token; a row whose `aiRaw` does not parse is skipped.
export async function recentCorrections(db: Database, userId: string): Promise<Correction[]> {
  const rows = await db
    .select({ name: mealItems.name, grams: mealItems.grams, aiRaw: mealItems.aiRaw })
    .from(mealItems)
    .where(
      and(
        eq(mealItems.userId, userId),
        eq(mealItems.source, 'ai'),
        isNull(mealItems.deletedAt),
        sql`${mealItems.aiRaw} ->> 'remember' = 'true'`,
      ),
    )
    .orderBy(desc(mealItems.updatedAt))
    .limit(aiConfig.visionCorrectionsMax)
  return rows.flatMap((row) => {
    const estimate = estimateAiRawSchema.safeParse(row.aiRaw)
    return estimate.success ? [{ estimate: estimate.data, name: row.name, grams: row.grams }] : []
  })
}

const entryLabel = (ids: PromptIds, id: string | null, seen: string) => {
  const entry = id === null ? undefined : FOOD_ENTRIES.get(currentEntryId(id))
  return entry === undefined ? `"${seen}"` : `${ids.toPrompt(entry.id)} "${entry.nameEn}"`
}

// One line per correction for the prompt, naming entries as the prompt does.
export function correctionLines(ids: PromptIds, corrections: readonly Correction[]): string[] {
  return corrections.map(({ estimate, name, grams }) => {
    const before = `${entryLabel(ids, estimate.entryId, estimate.seen)}, ${String(estimate.grams)} g`
    return `you saw "${estimate.seen}" and estimated ${before}; the user logged "${name}", ${String(grams)} g`
  })
}

export const visionRequest = (corrections: readonly Correction[]) =>
  vision.prompt.request(correctionLines(vision.ids, corrections))

export const textMealRequest = (request: TextEstimateRequest, corrections: readonly Correction[]) =>
  textMeal.prompt.request(
    request.text,
    request.locale,
    request.answers,
    correctionLines(textMeal.ids, corrections),
  )
