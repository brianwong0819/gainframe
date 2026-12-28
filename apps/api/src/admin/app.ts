import type { MiddlewareHandler } from 'hono'

import { createBaseApp } from '../base-app.ts'
import type { AppEnv } from '../context.ts'
import type { Logger } from '../log.ts'
import { healthRoutes } from '../routes/health.ts'
import { type AdminRouteDeps, adminRoutes } from './routes.ts'

export interface AdminAppDeps extends AdminRouteDeps {
  log: Logger
  // Accepts only tokens of the admin user pool (auth.ts `requireUser`).
  requireAdmin: MiddlewareHandler<AppEnv>
}

// The admin page's API (ADR-0013). Only its own function serves it, never the
// app's API.
export function createAdminApp({ log, requireAdmin, ...deps }: AdminAppDeps) {
  const app = createBaseApp(log)
  app.route('/api/admin/health', healthRoutes())
  app.use('/api/admin/*', requireAdmin)
  app.route('/api/admin', adminRoutes(deps))
  return app
}
