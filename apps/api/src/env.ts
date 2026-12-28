import { z } from 'zod'

const databaseEnvSchema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
})

const envSchema = databaseEnvSchema.extend({
  // The Cognito user pool's issuer and the web app's client (auth.ts).
  AUTH_ISSUER: z.url({ protocol: /^https$/ }),
  AUTH_CLIENT_ID: z.string().min(1),
  // For the `anthropic` AI provider (src/ai/config.ts); without it AI calls fail.
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  // The VAPID private key, a P-256 key in PEM (src/notifications/web-push.ts);
  // without it the notification routes answer `notifications_unavailable`.
  VAPID_PRIVATE_KEY: z.string().startsWith('-----BEGIN').optional(),
})

export type Env = z.infer<typeof envSchema>

function parse<T>(schema: z.ZodType<T>, source: Record<string, string | undefined>): T {
  const result = schema.safeParse(source)
  if (!result.success) {
    throw new Error(
      `Invalid environment:\n${z.prettifyError(result.error)}\n` +
        'For local development, copy apps/api/.env.example to apps/api/.env.',
    )
  }
  return result.data
}

/** The API server's environment. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  return parse(envSchema, source)
}

/** Only the database, for the migration runner and the integration tests. */
export function parseDatabaseUrl(source: Record<string, string | undefined>): string {
  return parse(databaseEnvSchema, source).DATABASE_URL
}

// In Lambda, secrets stay in SSM Parameter Store; the environment holds only
// the parameter names, and the values are read once per cold start.
const lambdaEnvSchema = z.object({
  DATABASE_URL_PARAMETER: z.string().startsWith('/gainframe/'),
  AUTH_CONFIG_PARAMETER: z.string().startsWith('/gainframe/'),
  ANTHROPIC_API_KEY_PARAMETER: z.string().startsWith('/gainframe/'),
  VAPID_PRIVATE_KEY_PARAMETER: z.string().startsWith('/gainframe/'),
})

// Written by infra/modules/auth, and for the admin pool by infra/modules/admin, as JSON.
const authParameterSchema = z.object({ issuer: z.string(), clientId: z.string() })

const adminLambdaEnvSchema = z.object({
  AUTH_CONFIG_PARAMETER: z.string().startsWith('/gainframe/'),
  DATABASE_URL_PARAMETER: z.string().startsWith('/gainframe/'),
  // The app's user pool, whose users the page lists.
  APP_AUTH_ISSUER: z.url({ protocol: /^https$/ }),
  // The functions whose invocations are the app's requests, separated by commas.
  REQUEST_FUNCTIONS: z
    .string()
    .min(1)
    .transform((names) => names.split(',')),
  // Where infra/modules/monitoring counts the error lines.
  ERROR_NAMESPACE: z.string().startsWith('Gainframe/'),
})

/** The admin function's environment (infra/modules/admin). */
export async function loadAdminEnv(
  source: Record<string, string | undefined>,
  getParameter: (name: string) => Promise<string>,
) {
  const env = adminLambdaEnvSchema.parse(source)
  const [authConfig, databaseUrl] = await Promise.all([
    getParameter(env.AUTH_CONFIG_PARAMETER),
    getParameter(env.DATABASE_URL_PARAMETER),
  ])
  return {
    auth: authParameterSchema.parse(JSON.parse(authConfig)),
    databaseUrl: parseDatabaseUrl({ DATABASE_URL: databaseUrl }),
    appIssuer: env.APP_AUTH_ISSUER,
    requestFunctions: env.REQUEST_FUNCTIONS,
    errorNamespace: env.ERROR_NAMESPACE,
  }
}

export async function loadLambdaEnv(
  source: Record<string, string | undefined>,
  getParameter: (name: string) => Promise<string>,
): Promise<Env> {
  const result = lambdaEnvSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid Lambda environment:\n${z.prettifyError(result.error)}`)
  }
  const [databaseUrl, authConfig, anthropicApiKey, vapidPrivateKey] = await Promise.all([
    getParameter(result.data.DATABASE_URL_PARAMETER),
    getParameter(result.data.AUTH_CONFIG_PARAMETER),
    getParameter(result.data.ANTHROPIC_API_KEY_PARAMETER),
    getParameter(result.data.VAPID_PRIVATE_KEY_PARAMETER),
  ])
  const auth = authParameterSchema.parse(JSON.parse(authConfig))
  return parseEnv({
    DATABASE_URL: databaseUrl,
    AUTH_ISSUER: auth.issuer,
    AUTH_CLIENT_ID: auth.clientId,
    ANTHROPIC_API_KEY: anthropicApiKey,
    VAPID_PRIVATE_KEY: vapidPrivateKey,
  })
}

// The git SHA of the deployed build, included in every log line. CD stamps it
// into the Lambda environment (M0-10); local runs report `local`.
const releaseSchema = z.object({ RELEASE: z.string().min(1).default('local') })

export function readRelease(source: Record<string, string | undefined>): string {
  return releaseSchema.parse(source).RELEASE
}

// The jobs function the rest alarm job runs in (infra/modules/api,
// notifications/rest-alarm.ts), named in the Lambda environment.
const jobsFunctionSchema = z.object({ JOBS_FUNCTION_NAME: z.string().min(1) })

export function readJobsFunction(source: Record<string, string | undefined>): string {
  return jobsFunctionSchema.parse(source).JOBS_FUNCTION_NAME
}
