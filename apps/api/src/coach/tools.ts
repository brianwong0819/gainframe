import {
  BUILT_IN_EXERCISES,
  domainConfig,
  type Equipment,
  type Exercise,
  exerciseLogType,
  fromKg,
  type LighterDays,
  type LocalDate,
  type Locale,
  type LogType,
  type MuscleGroup,
  type WeightUnit,
} from '@gainframe/shared'
import { z } from 'zod'

import type { Database } from '../db/client.ts'
import { readUser } from '../jobs/user-data.ts'

// The coach's data tools (M6-02): read-only views of the signed-in user's
// synced rows, computed with the device's domain functions. The model chooses
// a tool and its parameters; whose data is read comes only from `userId`,
// which the endpoint takes from the verified token ("Rules" in docs/ai.md).
// Each tool's parameters are a strict Zod object, so a parameter the schema
// does not name (a user ID) is rejected, never read.

export interface CoachToolContext {
  db: Database
  userId: string
  // The user's day, in their time zone.
  today: LocalDate
  // The language names are returned in.
  locale: Locale
  // The user's training log and profile, read once per conversation turn.
  user: () => ReturnType<typeof readUser>
}

export function coachToolContext(input: Omit<CoachToolContext, 'user'>): CoachToolContext {
  let user: ReturnType<typeof readUser> | undefined
  return {
    ...input,
    user: () => (user ??= readUser(input.db, input.userId)),
  }
}

export interface CoachTool {
  name: string
  // Read by the model to choose the tool: what it returns and when to use it.
  description: string
  input: z.ZodType<Record<string, unknown>>
  // Validates `input` first; the result is JSON for the model.
  call: (context: CoachToolContext, input: unknown) => Promise<CoachToolResult>
}

export type CoachToolResult = { ok: true; value: unknown } | { ok: false; error: string }

export function defineTool<Schema extends z.ZodType<Record<string, unknown>>>(tool: {
  name: string
  description: string
  input: Schema
  run: (context: CoachToolContext, input: z.output<Schema>) => Promise<unknown>
}): CoachTool {
  return {
    name: tool.name,
    description: tool.description,
    input: tool.input,
    call: async (context, input) => {
      const parsed = tool.input.safeParse(input)
      if (!parsed.success) return { ok: false, error: z.prettifyError(parsed.error) }
      return { ok: true, value: await tool.run(context, parsed.data) }
    },
  }
}

// Weights for the model: in the unit the user chose for the exercise, to one
// decimal, so the coach quotes what the user sees in the app.
export const weightIn = (kg: number, unit: WeightUnit) => Math.round(fromKg(kg, unit) * 10) / 10

// The weeks without a new best that make a plateau, for the descriptions the
// model reads.
export const FLAT_WEEKS = String(domainConfig.plateau.flatDays / 7)

// The latest lighter week (M9-10) that ended on `from` or later, in progress or
// about to start included; null without one. A stall is counted from the day
// after it, so the coach has to know it to explain the count.
export function lighterWeekSince(weeks: readonly LighterDays[], from: LocalDate) {
  const latest = weeks
    .filter(({ deletedAt, endsOn }) => deletedAt === null && endsOn >= from)
    .toSorted((a, b) => b.endsOn.localeCompare(a.endsOn))[0]
  return latest === undefined ? null : { from: latest.startsOn, to: latest.endsOn }
}

export interface NamedExercise {
  id: string
  name: string
  nameZh: string | null
  nameEn: string | null
  aliases: readonly string[]
  muscle: MuscleGroup
  equipment: Equipment
  logType: LogType
  defaultRestS: number
}

// Every exercise the user can name, built-in and custom, by ID, with its name
// in `locale` (the other language when a custom one lacks it). Deleted custom
// exercises stay, so the workouts that used them keep their names.
export function exerciseIndex(
  custom: readonly Exercise[],
  locale: Locale,
): Map<string, NamedExercise> {
  const index = new Map<string, NamedExercise>()
  for (const exercise of [...BUILT_IN_EXERCISES, ...custom]) {
    const { nameZh, nameEn } = exercise
    const name = (locale === 'zh' ? (nameZh ?? nameEn) : (nameEn ?? nameZh)) ?? ''
    index.set(exercise.id, {
      id: exercise.id,
      name,
      nameZh,
      nameEn,
      aliases: 'aliases' in exercise ? exercise.aliases : [],
      muscle: exercise.muscle,
      equipment: exercise.equipment,
      logType: exerciseLogType(exercise),
      defaultRestS: exercise.defaultRestS,
    })
  }
  return index
}
