import { z } from 'zod'

// The photo estimate (M3-05): the device sends a re-encoded photo, the model
// names the foods it sees and their grams, and the server takes protein and
// energy from the bundled food table ("Food estimates" in docs/ai.md).

// Photo estimates per user and UTC day: the server's cap (`ai_usage`), and
// the number the device shows when it is reached.
export const FOOD_ESTIMATES_PER_DAY = 20

// The long edge, in pixels, the device scales a photo down to before sending it.
export const FOOD_PHOTO_LONG_EDGE_PX = 1568

// The largest photo the endpoint takes, decoded. The device re-encodes photos
// (long edge at most 1600 px, M3-03), which keeps a JPEG well under this.
const FOOD_PHOTO_BYTES_MAX = 1_500_000
// The same in base64, plus room for the rest of the JSON body.
export const FOOD_ESTIMATE_BODY_BYTES_MAX = Math.ceil(FOOD_PHOTO_BYTES_MAX / 3) * 4 + 1024

const foodPhotoTypeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp'])

// POST /api/food/estimate
export const foodEstimateRequestSchema = z.object({
  photo: z.object({
    type: foodPhotoTypeSchema,
    base64: z.base64().max(Math.ceil(FOOD_PHOTO_BYTES_MAX / 3) * 4),
  }),
})

const estimateConfidenceSchema = z.enum(['high', 'medium', 'low'])

// The most items and alternatives one estimate holds. Photo prompt v6 asks for
// at most 10 items; the limit leaves room above that, because a reply over it
// is refused whole.
const ESTIMATE_ITEMS_MAX = 20
const ESTIMATE_ALTERNATIVES_MAX = 4

// One food as the model returns it. `entryId` is a food table id, or null when
// nothing in the table fits; only then does the model give per-100 g figures.
// `seen` is what the model saw, in its own words ("what the model saw" on the
// correction sheet). The numeric limits are checked by Zod, not by the model's
// output format, which does not support them.
const visionItemSchema = z.object({
  seen: z.string().min(1).max(120),
  entryId: z.string().nullable(),
  grams: z.number().positive().max(3000),
  confidence: estimateConfidenceSchema,
  alternativeIds: z.array(z.string()).max(ESTIMATE_ALTERNATIVES_MAX),
  proteinPer100G: z.number().min(0).max(100).nullable(),
  kcalPer100G: z.number().min(0).max(900).nullable(),
})

// Why a photo cannot be counted well (prompt v2): the device turns it into
// advice on retaking it.
export const photoIssueSchema = z.enum(['no_food', 'dark', 'blurry', 'cut_off'])

// The model's whole reply. No items means no food could be named; then
// `photoIssue` says why.
export const visionReplySchema = z.object({
  dishName: z.string().min(1).max(120).nullable(),
  photoIssue: photoIssueSchema.nullable(),
  items: z.array(visionItemSchema).max(ESTIMATE_ITEMS_MAX),
})

// The reply of photo prompt v4 and later: each item also copies the English
// name of the entry it picks, written before the entry's number, so the
// server can catch a number that does not belong to the food the model meant
// (`apps/api/src/food/estimate.ts`). The name is dropped once checked.
const { seen, ...visionItemRest } = visionItemSchema.shape
const visionNamedItemSchema = z.object({
  seen,
  entryName: z.string().min(1).max(200).nullable(),
  ...visionItemRest,
})

export const visionNamedReplySchema = visionReplySchema.extend({
  items: z.array(visionNamedItemSchema).max(ESTIMATE_ITEMS_MAX),
})

// The figures printed on a packaged food's nutrition label, copied as printed:
// one column, per serving with its serving size or per 100 g with a serving
// of 100 g. The model copies them; code divides (`resolveEstimate`).
const packageLabelSchema = z.object({
  servingG: z.number().positive().max(3000),
  proteinG: z.number().min(0).max(300),
  kcal: z.number().min(0).max(5000),
})

// The reply of photo prompt v5 and later: each item also carries `label`, the
// nutrition label it was read from, or null for food without a legible label.
// The label comes before the entry, so the model reads it before choosing one.
const visionLabelledItemSchema = z.object({
  seen,
  label: packageLabelSchema.nullable(),
  entryName: visionNamedItemSchema.shape.entryName,
  ...visionItemRest,
})

export const visionLabelledReplySchema = visionReplySchema.extend({
  items: z.array(visionLabelledItemSchema).max(ESTIMATE_ITEMS_MAX),
})

// The model's item as stored and resolved: a v5 item keeps its label, so the
// figures can be counted from it again; earlier items have none.
const storedVisionItemSchema = visionItemSchema.extend({
  label: packageLabelSchema.nullable().optional(),
})

// The oil and sauce choice on the confirm screen (M3-06): the model cannot see
// either, so the user says whether the dish had less, the usual or more.
export const oilSauceSchema = z.enum(['less', 'usual', 'more'])

// The longest assumptions line a text estimate returns.
const ASSUMPTIONS_MAX_CHARS = 240

// A meal item's `aiRaw` for an estimated item: the model's item, whether the
// user kept "remember this correction" on when correcting it, and the meal's
// oil and sauce choice (M3-06). Remembered corrections are sent with later
// estimates as reference. `assumptions` is a text estimate's assumptions line
// (M3-10), kept so the meal sheet can show it after saving; null for a photo,
// and absent on items saved before it was stored.
export const estimateAiRawSchema = storedVisionItemSchema.extend({
  remember: z.boolean(),
  oilSauce: oilSauceSchema,
  assumptions: z.string().min(1).max(ASSUMPTIONS_MAX_CHARS).nullable().optional(),
})

export type VisionItem = z.infer<typeof storedVisionItemSchema>
export type EstimateAiRaw = z.infer<typeof estimateAiRawSchema>
export type OilSauce = z.infer<typeof oilSauceSchema>
export type VisionReply = z.infer<typeof visionReplySchema>
export type PhotoIssue = z.infer<typeof photoIssueSchema>

// One estimated item as the endpoint returns it: protein and energy for the
// estimated grams, computed in code. `nutrients` says where the figures came
// from: `table` (the entry's per-100 g values), `label` (the package's
// nutrition label, since vision v5) or `model` (no entry fitted, so the
// model's own figures); the confirm screen tags the last two. `raw` is the
// model's item unchanged; the confirm screen stores it, with `remember`, as
// the meal item's `aiRaw`.
const foodEstimateItemSchema = z.object({
  name: z.string().min(1).max(120),
  entryId: z.string().nullable(),
  grams: z.number().positive(),
  proteinG: z.number().min(0),
  kcal: z.number().min(0),
  nutrients: z.enum(['table', 'label', 'model']),
  confidence: estimateConfidenceSchema,
  alternativeIds: z.array(z.string()),
  raw: storedVisionItemSchema,
})

export const foodEstimateResponseSchema = z.object({
  dishName: z.string().nullable(),
  photoIssue: photoIssueSchema.nullable(),
  items: z.array(foodEstimateItemSchema),
  model: z.string(),
  promptVersion: z.int().positive(),
})

export type FoodEstimateItem = z.infer<typeof foodEstimateItemSchema>
export type FoodEstimateRequest = z.infer<typeof foodEstimateRequestSchema>
export type FoodEstimateResponse = z.infer<typeof foodEstimateResponseSchema>

// The text estimate (M3-10): the user describes a meal in a sentence; the
// model names the foods and their grams the same way as for a photo, and may
// ask up to two short questions whose answer would change the figures a lot
// (portion, cooking method). Its items are always its best guess, so the user
// can skip the questions; answering sends the sentence again with the answers.
export const TEXT_MEAL_CHARS_MAX = 300
const TEXT_QUESTIONS_MAX = 2

const textAnswerSchema = z.object({
  question: z.string().min(1).max(160),
  answer: z.string().trim().min(1).max(80),
})

// POST /api/food/estimate-text. `locale` is the language of the questions and
// the assumptions line.
export const textEstimateRequestSchema = z.object({
  text: z.string().trim().min(1).max(TEXT_MEAL_CHARS_MAX),
  locale: z.enum(['zh', 'en']),
  answers: z.array(textAnswerSchema).max(TEXT_QUESTIONS_MAX),
})

const textQuestionSchema = z.object({
  question: z.string().min(1).max(160),
  options: z.array(z.string().min(1).max(40)).min(2).max(4),
})

// The model's whole reply. `assumptions` says in one sentence what it assumed
// where the description left something open; no items means the text named no
// food.
export const textMealReplySchema = z.object({
  dishName: z.string().min(1).max(120).nullable(),
  questions: z.array(textQuestionSchema).max(TEXT_QUESTIONS_MAX),
  assumptions: z.string().min(1).max(ASSUMPTIONS_MAX_CHARS).nullable(),
  items: z.array(visionItemSchema).max(ESTIMATE_ITEMS_MAX),
})

export const textEstimateResponseSchema = z.object({
  dishName: z.string().nullable(),
  questions: z.array(textQuestionSchema),
  assumptions: z.string().nullable(),
  items: z.array(foodEstimateItemSchema),
  model: z.string(),
  promptVersion: z.int().positive(),
})

export type TextAnswer = z.infer<typeof textAnswerSchema>
export type TextQuestion = z.infer<typeof textQuestionSchema>
export type TextEstimateRequest = z.infer<typeof textEstimateRequestSchema>
export type TextEstimateResponse = z.infer<typeof textEstimateResponseSchema>
export type TextMealReply = z.infer<typeof textMealReplySchema>
