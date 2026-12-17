import {
  BUILT_IN_EXERCISES,
  type BuiltInExercise,
  equipmentSchema,
  type ExerciseLookupAnswer,
  lookupConfidenceSchema,
  muscleGroupSchema,
} from '@gainframe/shared'
import { z } from 'zod'

import * as lookupV1 from '../../prompts/exercise-lookup/v1.ts'
import { aiConfig } from '../ai/config.ts'
import type { AiResult, createAi } from '../ai/generate.ts'
import type { Logger } from '../log.ts'

const PROMPTS = { 1: lookupV1 } as const

function prompt(version: number) {
  if (version !== 1) throw new Error(`No exercise lookup prompt version ${String(version)}`)
  return PROMPTS[version]
}

const nameSchema = z.string().trim().min(1).max(80)
const cueSchema = z.string().trim().min(1).max(80)

// The model's reply. `builtIn` is the exercise's number in the prompt's
// library, which holds only within one request; `builtInName` is its English
// name, copied so that a slip between the two is caught and retried.
export function lookupReplySchema(library: readonly BuiltInExercise[]) {
  return z
    .strictObject({
      kind: z.enum(['builtIn', 'new', 'unknown']),
      builtIn: z.int().min(1).nullable(),
      builtInName: z.string().nullable(),
      nameEn: nameSchema.nullable(),
      nameZh: nameSchema.nullable(),
      muscle: muscleGroupSchema.nullable(),
      secondaryMuscles: z.array(muscleGroupSchema).max(3),
      equipment: equipmentSchema.nullable(),
      restS: z.literal([60, 90, 120, 180]).nullable(),
      cuesEn: z.array(cueSchema).max(3),
      cuesZh: z.array(cueSchema).max(3),
      confidence: lookupConfidenceSchema,
    })
    .superRefine((reply, context) => {
      const issue = (path: string, message: string) => {
        context.addIssue({ code: 'custom', path: [path], message })
      }
      if (reply.kind === 'builtIn') {
        const entry = reply.builtIn === null ? undefined : library[reply.builtIn - 1]
        if (entry === undefined) issue('builtIn', 'Give the number of a library exercise')
        else if (entry.nameEn.toLowerCase() !== reply.builtInName?.trim().toLowerCase()) {
          issue('builtInName', `Number ${String(reply.builtIn)} is "${entry.nameEn}"`)
        }
      }
      if (reply.kind === 'new') {
        if (reply.nameEn === null && reply.nameZh === null) issue('nameEn', 'Name the exercise')
        if (reply.muscle === null) issue('muscle', 'Give the main muscle')
        if (reply.equipment === null) issue('equipment', 'Give the equipment')
        if (reply.restS === null) issue('restS', 'Give the rest')
      }
    })
}
export type LookupReply = z.infer<ReturnType<typeof lookupReplySchema>>

// The device's answer from a checked reply. Secondary muscles are cleaned
// rather than retried: the main one and repeats are dropped, and a full-body
// exercise has none, as the form's muscle picker allows.
export function lookupResponse(
  reply: LookupReply,
  library: readonly BuiltInExercise[],
): ExerciseLookupAnswer {
  const entry = reply.builtIn === null ? undefined : library[reply.builtIn - 1]
  if (reply.kind === 'builtIn' && entry !== undefined) {
    return { kind: 'builtIn', exerciseId: entry.id, confidence: reply.confidence }
  }
  const { muscle, equipment, restS } = reply
  if (reply.kind !== 'new' || muscle === null || equipment === null || restS === null) {
    return { kind: 'unknown' }
  }
  const secondaryMuscles =
    muscle === 'full_body'
      ? []
      : [...new Set(reply.secondaryMuscles)].filter((m) => m !== muscle && m !== 'full_body')
  return {
    kind: 'new',
    confidence: reply.confidence,
    exercise: {
      nameEn: reply.nameEn,
      nameZh: reply.nameZh,
      muscle,
      secondaryMuscles,
      equipment,
      defaultRestS: restS,
      cues: { en: reply.cuesEn, zh: reply.cuesZh },
    },
  }
}

/**
 * Looks up a typed exercise name with the model. `userId` comes from the
 * verified token, never from the request body.
 */
export async function lookUpExercise(
  generate: ReturnType<typeof createAi>,
  input: { userId: string; log: Logger; name: string },
): Promise<AiResult<ExerciseLookupAnswer>> {
  const { system, request } = prompt(aiConfig.features.exerciseLookup.promptVersion)
  const result = await generate({
    feature: 'exerciseLookup',
    userId: input.userId,
    log: input.log,
    system: system(BUILT_IN_EXERCISES),
    content: [{ type: 'text', text: request(input.name) }],
    schema: lookupReplySchema(BUILT_IN_EXERCISES),
  })
  if (!result.ok) return result
  return { ...result, value: lookupResponse(result.value, BUILT_IN_EXERCISES) }
}
