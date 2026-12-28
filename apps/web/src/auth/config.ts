import { z } from 'zod'

// The Cognito managed login origin and the web app client, set at build time
// from the Terraform outputs (deploy.yml). A build without them (prod until
// M2-07, local builds) has no sign-in.
const authConfigSchema = z.object({
  origin: z.url({ protocol: /^https$/ }),
  clientId: z.string().min(1),
})
export type AuthConfig = z.infer<typeof authConfigSchema>

function read(origin: string | undefined, clientId: string | undefined): AuthConfig | null {
  const result = authConfigSchema.safeParse({ origin, clientId })
  return result.success ? result.data : null
}

// Next.js puts these values in the bundle only where each is written out in full.
export const readAuthConfig = () =>
  read(process.env.NEXT_PUBLIC_AUTH_ORIGIN, process.env.NEXT_PUBLIC_AUTH_CLIENT_ID)

/** The admin account's own user pool (ADR-0013). */
export const readAdminAuthConfig = () =>
  read(process.env.NEXT_PUBLIC_ADMIN_AUTH_ORIGIN, process.env.NEXT_PUBLIC_ADMIN_AUTH_CLIENT_ID)
