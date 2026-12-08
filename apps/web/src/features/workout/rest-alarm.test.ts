import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { z } from 'zod'

import type { ApiClient, ApiRequest } from '@/api/client'

import { createRestAlarmSender, restAlarmWatchConfig, watchRestAlarm } from './rest-alarm'

// Records each request body; `offline` makes the next requests fail.
function fakeApi() {
  const bodies: unknown[] = []
  const network = { offline: false }
  const api: ApiClient = {
    stream: () => Promise.reject(new Error('not used')),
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

describe('watchRestAlarm', () => {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  const start = Date.parse('2026-12-04T10:00:00.000Z')
  const endsAt = '2026-12-04T10:01:30.000Z'
  const cancelAt = Date.parse(endsAt) - restAlarmWatchConfig.cancelBeforeEndMs
  const message = () => ({ title: 'Rest over', body: 'Next: Bench press' })

  function setVisibility(state: 'hidden' | 'visible') {
    page.visibilityState = state
    page.dispatchEvent(new Event('visibilitychange'))
  }

  // Every request reaches the fake API before the test reads it.
  async function settle() {
    await vi.advanceTimersByTimeAsync(0)
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: start })
    page.visibilityState = 'visible'
    vi.stubGlobal('document', page)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('sends the alert when the rest starts, before the page can be suspended', async () => {
    const { api, bodies } = fakeApi()
    const stop = watchRestAlarm(createRestAlarmSender(api), endsAt, message)
    await settle()
    expect(bodies).toEqual([rest(endsAt)])
    stop()
  })

  it('cancels the alert shortly before the end while the app is on screen', async () => {
    const { api, bodies } = fakeApi()
    const stop = watchRestAlarm(createRestAlarmSender(api), endsAt, message)
    await vi.advanceTimersByTimeAsync(cancelAt - start)
    expect(bodies).toEqual([rest(endsAt), { endsAt: null }])
    stop()
  })

  it('keeps the alert of a page hidden for the whole rest', async () => {
    const { api, bodies } = fakeApi()
    const stop = watchRestAlarm(createRestAlarmSender(api), endsAt, message)
    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(Date.parse(endsAt) - start)
    expect(bodies).toEqual([rest(endsAt)])
    stop()
  })

  it('cancels on return to the app in the last seconds, and sends again on leaving', async () => {
    const { api, bodies } = fakeApi()
    const stop = watchRestAlarm(createRestAlarmSender(api), endsAt, message)
    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(cancelAt - start + 1000)
    setVisibility('visible')
    await settle()
    setVisibility('hidden')
    await settle()
    expect(bodies).toEqual([rest(endsAt), { endsAt: null }, rest(endsAt)])
    stop()
  })

  it('sends nothing when the page hides after the rest has ended', async () => {
    const { api, bodies } = fakeApi()
    const stop = watchRestAlarm(createRestAlarmSender(api), endsAt, message)
    await vi.advanceTimersByTimeAsync(Date.parse(endsAt) - start + 1000)
    setVisibility('hidden')
    await settle()
    expect(bodies).toEqual([rest(endsAt), { endsAt: null }])
    stop()
  })

  it('stops watching after cleanup, when the rest moved or ended', async () => {
    const { api, bodies } = fakeApi()
    const stop = watchRestAlarm(createRestAlarmSender(api), endsAt, message)
    stop()
    await vi.advanceTimersByTimeAsync(cancelAt - start)
    setVisibility('hidden')
    await settle()
    expect(bodies).toEqual([rest(endsAt)])
  })
})
