import type { LambdaContext } from '@hono/aws-lambda'
import type { Context } from 'hono'

import type { Logger } from './log.ts'

// The Hono environment shared by the app and its route modules.
export interface AppEnv {
  // Set by @hono/aws-lambda in Lambda; absent under the Node dev server and in tests.
  Bindings: { lambdaContext?: Pick<LambdaContext, 'awsRequestId'> }
  // `userId` (the Cognito `sub`) and `username` (the Cognito user name, which
  // differs from `sub` for a Google-only user) are set by `requireUser`
  // (auth.ts) on routes that need a signed-in user.
  Variables: {
    requestId: string
    log: Logger
    userId?: string
    username?: string
  }
}

// The user of a route behind `requireUser`. A route reached without it is a
// mistake in app.ts, so it fails instead of answering for nobody.
export function signedInUser(c: Context<AppEnv>): string {
  const { userId } = c.var
  if (userId === undefined) throw new Error('route reached without requireUser')
  return userId
}

export function signedInUsername(c: Context<AppEnv>): string {
  const { username } = c.var
  if (username === undefined) throw new Error('route reached without requireUser')
  return username
}
