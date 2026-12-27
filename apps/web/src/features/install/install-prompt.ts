'use client'

import { useSyncExternalStore } from 'react'

// Chrome on Android offers to install the app through an event, which this
// store keeps so that a button can ask at the right moment (M7-40). TypeScript
// has no type for it, because only Chromium has it:
// https://developer.mozilla.org/docs/Web/API/BeforeInstallPromptEvent
interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const isInstallPrompt = (event: Event): event is InstallPromptEvent =>
  'prompt' in event && typeof event.prompt === 'function'

/**
 * Whether the browser can ask to install the app now, is asking or installing
 * it, or has just installed it.
 */
type InstallState = 'none' | 'ready' | 'asking' | 'installed'

export function createInstallPrompt() {
  let kept: InstallPromptEvent | null = null
  let state: InstallState = 'none'
  const listeners = new Set<() => void>()

  function set(next: InstallState, event: InstallPromptEvent | null) {
    state = next
    kept = event
    for (const listener of listeners) listener()
  }

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getState: () => state,

    /** Starts before React, because the browser sends the event only once. */
    watch: (page: Pick<Window, 'addEventListener'>) => {
      page.addEventListener('beforeinstallprompt', (event) => {
        if (!isInstallPrompt(event)) return
        event.preventDefault()
        set('ready', event)
      })
      page.addEventListener('appinstalled', () => {
        set('installed', null)
      })
    },

    /** Shows the browser's own question. It answers once, so the steps stand in after a no. */
    ask: async () => {
      const event = kept
      if (event === null) return
      set('asking', null)
      try {
        await event.prompt()
        const { outcome } = await event.userChoice
        if (outcome === 'dismissed') set('none', null)
      } catch (reason) {
        set('none', null)
        throw reason
      }
    },
  }
}

export const installPrompt = createInstallPrompt()

export function useInstallState(): InstallState {
  return useSyncExternalStore(installPrompt.subscribe, installPrompt.getState, () => 'none')
}
