/**
 * Runs the site's CloudFront Function (infra/modules/site/route-function.js)
 * in Node, rendered the way Terraform renders it, so the e2e server and the
 * unit tests route requests exactly as CloudFront does.
 */
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

import { z } from 'zod'

const siteModule = new URL('../../../infra/modules/site/', import.meta.url)

const routeFileSchema = z.object({ pages: z.array(z.string()), devPages: z.array(z.string()) })
// A function answers with the request it changed, or with a redirect of its own.
const answerSchema = z.union([
  z.object({ uri: z.string() }).transform(({ uri }) => uri),
  z
    .object({
      statusCode: z.literal(302),
      headers: z.object({ location: z.object({ value: z.string() }) }),
    })
    .transform(({ headers }) => `302 ${headers.location.value}`),
])

/** The exported routes Terraform builds the function with. */
export const siteRoutes = routeFileSchema.parse(
  JSON.parse(readFileSync(new URL('routes.json', siteModule), 'utf8')),
)

/**
 * Returns a function that maps a request path to the object CloudFront fetches,
 * or to `302 <address>`. Without `adminAddress` the admin page is served here,
 * as the device tests need it.
 */
export function loadRouteFunction(
  routes: readonly string[],
  adminAddress: string | null = null,
): (uri: string) => string {
  return run(
    readFileSync(new URL('route-function.js', siteModule), 'utf8')
      .replace('ROUTE_TABLE', JSON.stringify(Object.fromEntries(routes.map((r) => [r, true]))))
      .replace('ADMIN_ADDRESS', JSON.stringify(adminAddress)),
  )
}

/** The same for the admin page's own address (infra/modules/site/admin.tf). */
export function loadAdminRouteFunction(): (uri: string) => string {
  return run(readFileSync(new URL('admin-route-function.js', siteModule), 'utf8'))
}

function run(source: string): (uri: string) => string {
  // CloudFront runs the file as a script that defines handler(); so does a fresh VM context.
  return (uri) =>
    answerSchema.parse(
      runInNewContext(`${source}\nhandler(event)`, { event: { request: { uri } } }),
    )
}
