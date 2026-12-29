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

import { accessToken, endSession } from './session'

const TIMEOUT_MS = 20 * 1000

/** The session has ended, or the server does not accept it: sign in again. */
export class AdminSignedOutError extends Error {
  constructor() {
    super('admin session ended')
    this.name = 'AdminSignedOutError'
  }
}

async function send(path: string, change?: AdminChange): Promise<Response> {
  const token = await accessToken(readAdminAuthConfig())
  if (token === null) throw new AdminSignedOutError()
  const headers = new Headers({ [TOKEN_HEADER]: tokenHeaderValue(token) })
  const body = change === undefined ? null : JSON.stringify(change)
  if (body !== null) {
    headers.set('content-type', 'application/json')
    headers.set('x-amz-content-sha256', await sha256Hex(body))
  }
  const response = await overNetwork(
    fetch(path, {
      method: body === null ? 'GET' : 'PATCH',
      headers,
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }),
  )
  if (response.status === 401) {
    endSession()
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
