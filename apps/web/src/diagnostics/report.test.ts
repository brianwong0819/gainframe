import { afterEach, describe, expect, it, vi } from 'vitest'

import { ConnectionError } from '../api/connection-error'

import { recordError } from './error-log'
import { reportError } from './report'

vi.mock('../db/client', () => ({ db: {} }))
vi.mock('./error-log', async (original) => ({
  ...(await original()),
  recordError: vi.fn(() => Promise.resolve()),
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('reportError', () => {
  it('records an error but not a lost connection', () => {
    vi.stubGlobal('window', { location: { pathname: '/' } })
    reportError('api', new ConnectionError(new TypeError('Load failed')))
    expect(recordError).not.toHaveBeenCalled()
    reportError('api', new TypeError('x is undefined'))
    expect(recordError).toHaveBeenCalledOnce()
  })
})
