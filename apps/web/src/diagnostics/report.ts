import type { ClientErrorSource } from '@gainframe/shared'

import { ConnectionError } from '../api/connection-error'
import { db } from '../db/client'
import { release } from '../release'

import { describeError, recordError } from './error-log'

/**
 * Records an error caught on this device, for Settings → Diagnostics. The route
 * is the path only: a query string could carry user input. A lost connection is
 * expected on a phone and is left out.
 */
export function reportError(source: ClientErrorSource, reason: unknown): void {
  if (reason instanceof ConnectionError) return
  recordError(db, {
    source,
    ...describeError(reason),
    route: window.location.pathname,
    release,
    at: new Date().toISOString(),
  }).catch(() => {
    // Recording failed (storage full or blocked). Nothing else can show the
    // error, and reporting this failure could loop, so it is dropped.
  })
}
