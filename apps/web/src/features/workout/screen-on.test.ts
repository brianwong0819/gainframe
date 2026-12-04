import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A wake lock stand-in: iOS releases the lock while the page is hidden and may
// refuse a request made outside a user gesture.
class FakeWakeLock {
  requests = 0
  refuse = false
  held: { released: boolean; release: () => Promise<void> } | null = null

  request(): Promise<unknown> {
    this.requests += 1
    if (this.refuse) return Promise.reject(new Error('NotAllowedError'))
    const lock = {
      released: false,
      release: () => {
        lock.released = true
        return Promise.resolve()
      },
    }
    this.held = lock
    return Promise.resolve(lock)
  }
}

const page = Object.assign(new EventTarget(), { visibilityState: 'visible' })
let wakeLock = new FakeWakeLock()

function setVisibility(state: 'hidden' | 'visible') {
  page.visibilityState = state
  page.dispatchEvent(new Event('visibilitychange'))
}

async function watching() {
  vi.resetModules()
  const { watchScreenOn } = await import('./screen-on')
  const stop = watchScreenOn()
  await Promise.resolve()
  return stop
}

beforeEach(() => {
  wakeLock = new FakeWakeLock()
  page.visibilityState = 'visible'
  vi.stubGlobal('document', page)
  vi.stubGlobal('navigator', { wakeLock })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('watchScreenOn', () => {
  it('takes the lock once while it holds', async () => {
    const stop = await watching()
    page.dispatchEvent(new Event('touchend'))
    expect(wakeLock.requests).toBe(1)
    expect(wakeLock.held?.released).toBe(false)
    stop()
  })

  it('takes the lock again when the page returns after iOS released it', async () => {
    const stop = await watching()
    await wakeLock.held?.release()
    setVisibility('hidden')
    setVisibility('visible')
    await Promise.resolve()
    expect(wakeLock.requests).toBe(2)
    expect(wakeLock.held?.released).toBe(false)
    stop()
  })

  it('tries again at the next tap after a refused request', async () => {
    wakeLock.refuse = true
    const stop = await watching()
    await Promise.resolve()
    wakeLock.refuse = false
    page.dispatchEvent(new Event('touchend'))
    await Promise.resolve()
    expect(wakeLock.requests).toBe(2)
    expect(wakeLock.held?.released).toBe(false)
    stop()
  })

  it('releases the lock and stops listening after cleanup', async () => {
    const stop = await watching()
    const held = wakeLock.held
    stop()
    page.dispatchEvent(new Event('touchend'))
    expect(held?.released).toBe(true)
    expect(wakeLock.requests).toBe(1)
  })

  it('releases a lock granted after the workout ended', async () => {
    vi.resetModules()
    const { watchScreenOn } = await import('./screen-on')
    watchScreenOn()()
    await Promise.resolve()
    await Promise.resolve()
    expect(wakeLock.held?.released).toBe(true)
  })
})
