// The lock-screen alert at the end of a rest (M5-02, ADR-0011): the device
// sends the rest's end to the API as soon as it starts, moves or ends, rather
// than through the outbox, which may wait seconds; the API pushes "rest over"
// on that second. Signed out, offline or in a build without sign-in nothing is
// sent, and the in-app cue (ADR-0005) is all there is.
import type { RestAlarmRequest } from '@gainframe/shared'
import { z } from 'zod'

import type { ApiClient } from '@/api/client'

/**
 * A sender that keeps the requests in order, so a quick +15 s after a rest
 * starts cannot reach the API before the start, and skips a request that
 * repeats the last one sent. A failed request is not retried: the next change
 * sends the state again. A failure the server answered is already recorded
 * for Diagnostics by the API client.
 */
export function createRestAlarmSender(api: ApiClient | null) {
  let queue = Promise.resolve()
  // The end the server holds as far as this device knows: null for none,
  // undefined after a failed request, when either may be true.
  let last: string | null | undefined = null

  return (request: RestAlarmRequest): Promise<void> => {
    if (api === null || request.endsAt === last) return queue
    last = request.endsAt
    queue = queue
      .then(() =>
        api.request(z.undefined(), {
          method: 'PUT',
          path: '/api/notifications/rest',
          body: request,
        }),
      )
      .catch(() => {
        last = undefined
      })
    return queue
  }
}
