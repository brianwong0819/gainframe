import { randomUUID } from 'node:crypto'

import { Hono } from 'hono'
import { matchedRoutes } from 'hono/route'

import type { AppEnv } from './context.ts'
import { errorBody } from './error-body.ts'
import { errorFields, type Logger } from './log.ts'

// The Lambda request ID also tags the runtime's own START/END/REPORT lines.
// `bindings` is undefined when tests call `app.request()` without bindings.
function lambdaRequestId(bindings: AppEnv['Bindings'] | undefined): string | undefined {
  return bindings?.lambdaContext?.awsRequestId
}

// What the API (app.ts) and the admin function (admin/app.ts) share: the request
// ID, one access line a request, and the answers to an unknown route and an
// unexpected error.
export function createBaseApp(log: Logger): Hono<AppEnv> {
  const app = new Hono<AppEnv>()

  // Request ID and access log. Registered first, so it wraps every route,
  // the not-found handler and the error handler.
  app.use(async (c, next) => {
    const start = performance.now()
    const requestId = lambdaRequestId(c.env) ?? randomUUID()
    const requestLog = log.child({ requestId })
    c.set('requestId', requestId)
    c.set('log', requestLog)
    await next()

    c.header('x-request-id', requestId)
    // The route pattern, never the path or query string, which can hold IDs or
    // personal data. Middleware (`use`, method ALL) is skipped, so a request that
    // matched no route logs null.
    const route = matchedRoutes(c).findLast((match) => match.method !== 'ALL')?.path ?? null
    requestLog.info('request', {
      method: c.req.method,
      route,
      status: c.res.status,
      // The Cognito `sub` once a route has verified the token; never the email.
      userId: c.var.userId ?? null,
      durationMs: Math.round(performance.now() - start),
    })
  })

  app.notFound((c) => c.json(errorBody('not_found', 'Not found', c.var.requestId), 404))

  // The one place an unexpected error is logged. The response never carries
  // the error message, which can contain internal details.
  app.onError((error, c) => {
    c.var.log.error('unhandled error', errorFields(error))
    return c.json(errorBody('internal_error', 'Internal server error', c.var.requestId), 500)
  })

  return app
}
