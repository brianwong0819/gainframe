import { describe, expect, it } from 'vitest'
import type { z } from 'zod'

import type { ApiClient, ApiRequest } from '@/api/client'

import { createRestAlarmSender } from './rest-alarm'

// Records each request body; `offline` makes the next requests fail.
function fakeApi() {
  const bodies: unknown[] = []
  const network = { offline: false }
  const api: ApiClient = {
    request: <T>(schema: z.ZodType<T>, request: ApiRequest) => {
      bodies.push(request.body)
      if (network.offline) return Promise.reject(new TypeError('Failed to fetch'))
      return Promise.resolve(schema.parse(undefined))
    },
  }
  return { api, bodies, network }
}

const rest = (endsAt: string) => ({ endsAt, title: 'Rest over', body: 'Next: Bench press' })

describe('createRestAlarmSender', () => {
  it('sends a rest, each move of its end, and its end', async () => {
    const { api, bodies } = fakeApi()
    const send = createRestAlarmSender(api)
    await send(rest('2026-12-04T10:01:30.000Z'))
    await send(rest('2026-12-04T10:01:45.000Z'))
    await send({ endsAt: null })
    expect(bodies).toEqual([
      rest('2026-12-04T10:01:30.000Z'),
      rest('2026-12-04T10:01:45.000Z'),
      { endsAt: null },
    ])
  })

  it('skips a request that repeats the last one, and an end with no rest sent', async () => {
    const { api, bodies } = fakeApi()
    const send = createRestAlarmSender(api)
    await send({ endsAt: null })
    await send(rest('2026-12-04T10:01:30.000Z'))
    await send(rest('2026-12-04T10:01:30.000Z'))
    expect(bodies).toHaveLength(1)
  })

  it('keeps requests in the order they were made', async () => {
    const { api, bodies } = fakeApi()
    const send = createRestAlarmSender(api)
    void send(rest('2026-12-04T10:01:30.000Z'))
    await send({ endsAt: null })
    expect(bodies).toEqual([rest('2026-12-04T10:01:30.000Z'), { endsAt: null }])
  })

  it('sends the end again after a failed request, since the server may hold either', async () => {
    const { api, bodies, network } = fakeApi()
    const send = createRestAlarmSender(api)
    await send(rest('2026-12-04T10:01:30.000Z'))
    network.offline = true
    await send({ endsAt: null })
    network.offline = false
    await send({ endsAt: null })
    expect(bodies).toEqual([rest('2026-12-04T10:01:30.000Z'), { endsAt: null }, { endsAt: null }])
  })

  it('sends nothing in a build without sign-in', async () => {
    await expect(createRestAlarmSender(null)({ endsAt: null })).resolves.toBeUndefined()
  })
})
