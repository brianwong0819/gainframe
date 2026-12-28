// Next.js runs this file before the app's own client code.
// zod-config must stay the first import: later imports build schemas.
import './zod-config'

import { reportError } from './diagnostics/report'
import { installPrompt } from './features/install/install-prompt'
import { trackHistoryDepth } from './ui/history-depth'
import { holdTypingLayout } from './ui/hold-typing-layout'
import { trackPlaces } from './ui/place'

// Lets every back link return to the page before it (src/ui/back-link.tsx).
trackHistoryDepth()

// Lets going back find a page where it was left.
trackPlaces()

// A tap into a docked text field, or from one onto a docked button, lands on it.
holdTypingLayout()

// Keeps Android's offer to install the app for the button that asks.
installPrompt.watch(window)

// Errors no error boundary catches: event handlers, timers, failed promises.
// Registered here so errors during the app's own start-up are recorded too.
window.addEventListener('error', (event) => {
  reportError('error', event.error ?? event.message)
})
window.addEventListener('unhandledrejection', (event) => {
  reportError('unhandledrejection', event.reason)
})

// Marks keyboard use, so focus rings show only for keyboard users (globals.css).
document.addEventListener(
  'keydown',
  () => {
    document.documentElement.dataset.input = 'keyboard'
  },
  true,
)
document.addEventListener(
  'pointerdown',
  () => {
    delete document.documentElement.dataset.input
  },
  true,
)
