// The admin page's calls (ADR-0013). They carry the admin account's token, never
// the app account's, so they do not go through `createApiClient`.
import {
  type AdminChange,
  type AdminOverview,
  adminOverviewSchema,
  TOKEN_HEADER,
  tokenHeaderValue,
} from '@gainframe/shared'

import { ApiRequestError, sha256Hex } from '@/api/client'
import { overNetwork } from '@/api/connection-error'
import { readAdminAuthConfig } from '@/auth/config'

import { accessToken, signOut } from './session'

const TIMEOUT_MS = 20 * 1000

/** The session has ended, or the server does not accept it: sign in again. */
export class AdminSignedOutError extends Error {
  constructor() {
    super('admin session ended')
    this.name = 'AdminSignedOutError'
  }
}

async function send(path: string, change?: AdminChange): Promise<Response> {
  const config = readAdminAuthConfig()
  const headers = new Headers()
  const body = change === undefined ? null : JSON.stringify(change)
  if (body !== null) {
    headers.set('content-type', 'application/json')
    headers.set('x-amz-content-sha256', await sha256Hex(body))
  }
  const call = (token: string) => {
    headers.set(TOKEN_HEADER, tokenHeaderValue(token))
    return overNetwork(
      fetch(path, {
        method: body === null ? 'GET' : 'PATCH',
        headers,
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }),
    )
  }
  const token = await accessToken(config)
  if (token === null) throw new AdminSignedOutError()
  let response = await call(token)
  if (response.status === 401) {
    // Refused before anything was done, so the same request can be sent again.
    const renewed = await accessToken(config, { refused: token })
    if (renewed === null) throw new AdminSignedOutError()
    response = await call(renewed)
  }
  if (response.status === 401) {
    void signOut(config)
    throw new AdminSignedOutError()
  }
  if (!response.ok) {
    throw new ApiRequestError(response.status, null, response.headers.get('x-request-id'))
  }
  return response
}

export async function readOverview(): Promise<AdminOverview> {
  const response = await send('/api/admin/overview')
  return adminOverviewSchema.parse(await overNetwork<unknown>(response.json()))
}

export async function changeAccount(id: string, change: AdminChange): Promise<void> {
  await send(`/api/admin/accounts/${id}`, change)
}
