import { describe, expect, it, vi } from 'vitest'

import { createSettleCounter } from './settle-counter'

const flush = () =>
  new Promise<void>((resolve) => {
    queueMicrotask(resolve)
  })

describe('createSettleCounter', () => {
  it('settles at mount when nothing is pending', () => {
    const onSettle = vi.fn()
    createSettleCounter(onSettle).settleIfIdle()
    expect(onSettle).toHaveBeenCalledOnce()
  })

  it('waits for every pending read', async () => {
    const onSettle = vi.fn()
    const counter = createSettleCounter(onSettle)
    const first = counter.pending()
    const second = counter.pending()
    counter.settleIfIdle()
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
})
