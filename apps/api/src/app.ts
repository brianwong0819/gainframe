import type { MiddlewareHandler } from 'hono'

import type { createAi } from './ai/generate.ts'
import type { IsAiMember } from './ai/members.ts'
import { createBaseApp } from './base-app.ts'
import type { createCoach } from './coach/answer.ts'
import type { AppEnv } from './context.ts'
import type { Database } from './db/client.ts'
import type { Logger } from './log.ts'
import type { StartPlateauJob } from './jobs/plateau.ts'
import type { StartRestAlarm } from './notifications/rest-alarm.ts'
import type { Notifier } from './notifications/web-push.ts'
import { accountRoutes, type DeleteIdentity } from './routes/account.ts'
import { aiAccessRoutes } from './routes/ai-access.ts'
import { clientErrorRoutes } from './routes/client-errors.ts'
import { coachRoutes } from './routes/coach.ts'
import { exerciseRoutes } from './routes/exercises.ts'
import { foodRoutes } from './routes/food.ts'
import { healthRoutes } from './routes/health.ts'
import { notificationRoutes } from './routes/notifications.ts'
import { syncRoutes } from './routes/sync.ts'

export interface AppDeps {
  log: Logger
  // Verifies the caller's token and sets `userId` (auth.ts `requireUser`).
  requireUser: MiddlewareHandler<AppEnv>
  db: Database
  deleteIdentity: DeleteIdentity
  // The AI call pipeline (ai/generate.ts); tests pass one with the fake provider.
  generate: ReturnType<typeof createAi>
  // The coach's tool loop (coach/answer.ts), on the same provider and caps.
  coach: ReturnType<typeof createCoach>
  // Asks the user pool whether a user may use AI now (ai/members.ts).
  isAiMember: IsAiMember
  // Web Push with the server's VAPID key, or null without one (routes/notifications.ts).
  notifier: Notifier
  // Starts the job that pushes the end of a rest (notifications/rest-alarm.ts).
  startRestAlarm: StartRestAlarm
  // Starts the plateau analysis after a finished workout (jobs/plateau.ts).
  startPlateauJob: StartPlateauJob
  // The server clock for the push clock-skew check; tests fix it.
  now?: () => Date
}

// Dependencies are passed in so tests can run without a database and capture log lines.
export function createApp({
  log,
  requireUser,
  db,
  deleteIdentity,
  generate,
  coach,
  isAiMember,
  notifier,
  startRestAlarm,
  startPlateauJob,
  now,
}: AppDeps) {
  const app = createBaseApp(log)

  // CloudFront forwards `/api/*` to the Lambda without stripping the prefix,
  // so every route is mounted under `/api`.
  app.route('/api/health', healthRoutes())

  // Every other route needs a signed-in user; an unknown route without a token
  // gets 401 rather than 404, so the API's shape is not visible to strangers.
  app.use('/api/*', requireUser)
  app.route('/api/sync', syncRoutes(db, startPlateauJob, isAiMember, now))
  app.route('/api/account', accountRoutes(db, deleteIdentity, now))
  app.route('/api/client-errors', clientErrorRoutes(db, now))
  app.route('/api/food', foodRoutes(db, generate, isAiMember))
  app.route('/api/exercises', exerciseRoutes(generate, isAiMember))
  app.route('/api/coach', coachRoutes(db, coach, isAiMember))
  app.route('/api/ai-access', aiAccessRoutes(db, isAiMember, now))
  app.route('/api/notifications', notificationRoutes(db, notifier, startRestAlarm, now))

  return app
}
