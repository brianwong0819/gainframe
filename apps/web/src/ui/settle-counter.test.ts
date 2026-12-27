import { describe, expect, it, vi } from 'vitest'

import { createSettleCounter } from './settle-counter'

const flush = () =>
  new Promise<void>((resolve) => {
    queueMicrotask(resolve)
  })

describe('createSettleCounter', () => {
  it('settles at mount when nothing is pending', () => {
    const onSettle = vi.fn()
    createSettleCounter(onSettle).attach()
    expect(onSettle).toHaveBeenCalledOnce()
  })

  it('waits for every pending read', async () => {
    const onSettle = vi.fn()
    const counter = createSettleCounter(onSettle)
    const first = counter.pending()
    const second = counter.pending()
    counter.attach()
    first()
    await flush()
    expect(onSettle).not.toHaveBeenCalled()
    second()
    await flush()
    expect(onSettle).toHaveBeenCalledOnce()
  })

  it('does not settle between a read that returns and the reads it reveals', async () => {
    const onSettle = vi.fn()
    const counter = createSettleCounter(onSettle)
    const parent = counter.pending()
    counter.attach()
    // One commit: the parent's read is released and its new children start theirs.
    parent()
    const child = counter.pending()
    await flush()
    expect(onSettle).not.toHaveBeenCalled()
    child()
    await flush()
    expect(onSettle).toHaveBeenCalledOnce()
  })

  it('counts a release only once and settles only once', async () => {
    const onSettle = vi.fn()
    const counter = createSettleCounter(onSettle)
    const first = counter.pending()
    const second = counter.pending()
    counter.attach()
    first()
    first()
    await flush()
    expect(onSettle).not.toHaveBeenCalled()
    second()
    await flush()
    const later = counter.pending()
    later()
    await flush()
    expect(onSettle).toHaveBeenCalledOnce()
  })

  it('does not settle when its reads are released by going away', async () => {
    const onSettle = vi.fn()
    const counter = createSettleCounter(onSettle)
    const read = counter.pending()
    const detach = counter.attach()
    detach()
    read()
    await flush()
    expect(onSettle).not.toHaveBeenCalled()
  })

  it('gives up once, and says when the late reads are in', async () => {
    const onSettle = vi.fn()
    const counter = createSettleCounter(onSettle)
    const read = counter.pending()
    counter.attach()
    const onCaughtUp = vi.fn()
    expect(counter.giveUp(onCaughtUp)).toBe(true)
    expect(onSettle).toHaveBeenCalledOnce()
    // One that starts as the first returns is late too.
    read()
    const second = counter.pending()
    await flush()
    expect(onCaughtUp).not.toHaveBeenCalled()
    second()
    await flush()
    counter.pending()()
    await flush()
    expect(onCaughtUp).toHaveBeenCalledOnce()
    expect(counter.giveUp(vi.fn())).toBe(false)
    expect(onSettle).toHaveBeenCalledOnce()
  })

  it('does not give up on a screen that has settled', () => {
    const counter = createSettleCounter(vi.fn())
    counter.attach()
    expect(counter.giveUp(vi.fn())).toBe(false)
  })
})
