// AWS Lambda entry point, bundled by rolldown.config.ts, for the API
// function, the jobs function and the coach function (`coachHandler`).
// CloudFront forwards `/api/*` to the API's function URL and `/api/coach` to
// the coach's; the same Hono app runs locally in dev.ts. A direct invocation
// with `{ "check": "database" }` runs the database check, `{ "check": "ai" }`
// one real model call, `{ "job": "rest-alarm", ... }` the rest alarm job,
// which the API starts in the jobs function, `{ "job": "plateau", ... }` the
// plateau analysis, which the API starts there after a finished workout, and
// `{ "job": "nudges" }` the nudge job, which EventBridge Scheduler starts
// there every 30 minutes in the evening, and `{ "job": "weekly" }` the weekly report, which
// it starts on Monday mornings.
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda'
import { handle, type LambdaContext, type LambdaEvent, streamHandle } from '@hono/aws-lambda'

import { cognitoIdentityDeleter } from './account/identity.ts'
import { type AiCheckEvent, checkAi, isAiCheckEvent } from './ai-check.ts'
import { configuredProvider } from './ai/claude.ts'
import { aiConfig } from './ai/config.ts'
import { cognitoAiMembers, cognitoIsAiMember } from './ai/members.ts'
import { createAi } from './ai/generate.ts'
import { usageStore } from './ai/usage.ts'
import { createApp } from './app.ts'
import { createCoach } from './coach/answer.ts'
import { createKeyCache, fetchJwks, requireUser } from './auth.ts'
import { checkDatabase, type DatabaseCheckEvent, isDatabaseCheckEvent } from './database-check.ts'
import { createDatabase, createPool, pingDatabase } from './db/client.ts'
import { loadLambdaEnv, readJobsFunction, readRelease } from './env.ts'
import {
  isPlateauJob,
  type PlateauJob,
  runPlateauJob,
  type StartPlateauJob,
} from './jobs/plateau.ts'
import { isWeeklyJob, runWeeklyJob, type WeeklyJob } from './jobs/weekly.ts'
import { createLogger } from './log.ts'
import { getParameter } from './parameters.ts'
import { isNudgeJob, type NudgeJob, runNudges } from './notifications/nudges.ts'
import {
  isRestAlarmJob,
  type RestAlarmJob,
  runRestAlarm,
  type StartRestAlarm,
} from './notifications/rest-alarm.ts'
import { configuredNotifier } from './notifications/web-push.ts'

const log = createLogger({ release: readRelease(process.env) })
const env = await loadLambdaEnv(process.env, getParameter)
const pool = createPool(env.DATABASE_URL, log)

const db = createDatabase(pool)
const provider = configuredProvider({
  provider: aiConfig.provider,
  region: aiConfig.region,
  anthropicApiKey: env.ANTHROPIC_API_KEY,
})
const generate = createAi({ provider, usage: usageStore(db) })
const coach = createCoach({ provider, usage: usageStore(db) })

const notifier = configuredNotifier(env.VAPID_PRIVATE_KEY)

// An asynchronous invocation: Lambda queues the event and answers at once.
const lambda = new LambdaClient({})
const jobsFunction = readJobsFunction(process.env)
const startJob = async (job: RestAlarmJob | PlateauJob) => {
  await lambda.send(
    new InvokeCommand({
      FunctionName: jobsFunction,
      InvocationType: 'Event',
      Payload: new TextEncoder().encode(JSON.stringify(job)),
    }),
  )
}
const startRestAlarm: StartRestAlarm = startJob
const startPlateauJob: StartPlateauJob = startJob

const auth = { issuer: env.AUTH_ISSUER, clientId: env.AUTH_CLIENT_ID }
const app = createApp({
  log,
  requireUser: requireUser(auth, createKeyCache(fetchJwks(auth.issuer))),
  db,
  deleteIdentity: cognitoIdentityDeleter(auth.issuer),
  generate,
  coach,
  isAiMember: cognitoIsAiMember(auth.issuer),
  notifier,
  startRestAlarm,
  startPlateauJob,
})
const http = handle(app)

// The coach function's handler (ADR-0012): the same app behind a function URL
// in RESPONSE_STREAM mode, so the coach's server-sent events reach the device
// as they are written. CloudFront sends it only /api/coach.
export const coachHandler = streamHandle(app)

function restAlarm(job: RestAlarmJob, context: LambdaContext, jobLog: typeof log) {
  if (notifier === null) throw new Error('rest alarm job without a VAPID key')
  return runRestAlarm(
    {
      db,
      send: notifier.send,
      start: startRestAlarm,
      log: jobLog,
      remainingMs: () => context.getRemainingTimeInMillis(),
    },
    job,
  )
}

function nudgeJob(jobLog: typeof log) {
  if (notifier === null) throw new Error('nudge job without a VAPID key')
  return runNudges({ db, send: notifier.send, log: jobLog, now: new Date() })
}

function plateauJob(job: PlateauJob, jobLog: typeof log) {
  return runPlateauJob(
    { db, generate, send: notifier?.send ?? null, log: jobLog, now: new Date() },
    job,
  )
}

function weeklyJob(jobLog: typeof log) {
  return runWeeklyJob({
    db,
    generate,
    aiMembers: cognitoAiMembers(auth.issuer),
    send: notifier?.send ?? null,
    log: jobLog,
    now: new Date(),
  })
}

export const handler = (
  event:
    | LambdaEvent
    | DatabaseCheckEvent
    | AiCheckEvent
    | RestAlarmJob
    | PlateauJob
    | NudgeJob
    | WeeklyJob,
  context: LambdaContext,
) => {
  const requestLog = log.child({ requestId: context.awsRequestId })
  if (isDatabaseCheckEvent(event)) return checkDatabase(() => pingDatabase(pool), requestLog)
  if (isAiCheckEvent(event)) return checkAi(generate, requestLog)
  if (isRestAlarmJob(event)) return restAlarm(event, context, requestLog)
  if (isPlateauJob(event)) return plateauJob(event, requestLog)
  if (isNudgeJob(event)) return nudgeJob(requestLog)
  if (isWeeklyJob(event)) return weeklyJob(requestLog)
  return http(event, context)
}
