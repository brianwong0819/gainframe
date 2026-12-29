// The admin page's API (ADR-0013). The emails in it are personal data: they are
// shown on the page and never logged.
import { z } from 'zod'

import { adminConfig } from '../config.ts'
import { instantSchema, localDateSchema } from './row.ts'

const countSchema = z.int().nonnegative()

const aiUseSchema = z.object({ calls: countSchema, costMicroUsd: countSchema })

export const adminAccountSchema = z.object({
  // The Cognito `sub`, which is the `user_id` of the account's rows. It has a
  // UUID's shape but not always its version and variant digits, which `z.uuid`
  // requires.
  id: z.guid(),
  email: z.string().nullable(),
  joinedAt: instantSchema,
  // Null until the account's first pull after its first backup.
  lastSeenAt: instantSchema.nullable(),
  storedBytes: countSchema,
  limitMb: countSchema,
  backupPaused: z.boolean(),
  aiAllowed: z.boolean(),
  // When the user asked for AI, while the owner has not answered (M6-08).
  aiRequestedAt: instantSchema.nullable(),
  // This month's (UTC, as the daily caps count).
  ai: aiUseSchema,
})
export type AdminAccount = z.infer<typeof adminAccountSchema>

export const adminOverviewSchema = z.object({
  asOf: instantSchema,
  // Oldest first; the last one is today. Days are the owner's (`adminConfig.timeZone`).
  days: z
    .array(z.object({ date: localDateSchema, requests: countSchema, errors: countSchema }))
    .length(adminConfig.trafficDays),
  databaseBytes: countSchema,
  // This month's, including calls of accounts deleted since and the deploy checks.
  ai: aiUseSchema,
  // The account used last comes first.
  accounts: z.array(adminAccountSchema),
})
export type AdminOverview = z.infer<typeof adminOverviewSchema>

// One change to one account.
export const adminChangeSchema = z.union([
  // Turning AI on also answers the account's request.
  z.strictObject({ aiAllowed: z.boolean() }),
  z.strictObject({ aiRequest: z.literal('declined') }),
  z.strictObject({ limitMb: z.literal(adminConfig.limitChoicesMb) }),
  z.strictObject({ backupPaused: z.boolean() }),
])
export type AdminChange = z.infer<typeof adminChangeSchema>
