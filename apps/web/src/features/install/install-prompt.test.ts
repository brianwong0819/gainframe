import { expect, it, vi } from 'vitest'

import { createInstallPrompt } from './install-prompt'

function offer(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn(() => Promise.resolve())
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt,
    userChoice: Promise.resolve({ outcome }),
  })
  return { event, prompt }
}

it("keeps the browser's offer for a tap, asks with it once, and falls back after a no", async () => {
  const page = new EventTarget()
  const store = createInstallPrompt()
  store.watch(page)
  expect(store.getState()).toBe('none')

  const { event, prompt } = offer('dismissed')
  page.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
  expect(store.getState()).toBe('ready')

  await store.ask()
  await store.ask()
  expect(prompt).toHaveBeenCalledTimes(1)
  expect(store.getState()).toBe('none')
})

it('knows once the app is installed', () => {
  const page = new EventTarget()
  const store = createInstallPrompt()
  store.watch(page)
  const listener = vi.fn()
  store.subscribe(listener)
  page.dispatchEvent(new Event('appinstalled'))
  expect(store.getState()).toBe('installed')
  expect(listener).toHaveBeenCalledTimes(1)
})

it('waits for the install after a yes', async () => {
  const page = new EventTarget()
  const store = createInstallPrompt()
  store.watch(page)
  page.dispatchEvent(offer('accepted').event)
  await store.ask()
  expect(store.getState()).toBe('asking')
  page.dispatchEvent(new Event('appinstalled'))
  expect(store.getState()).toBe('installed')
})
