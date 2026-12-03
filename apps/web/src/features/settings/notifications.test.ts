import { describe, expect, it } from 'vitest'

import { pushSupport } from './notifications'

// `navigator.standalone`: Safari on iOS has it, other browsers do not.
const safariTab = false
const homeScreenApp = true
const otherBrowser = undefined

describe('pushSupport', () => {
  it('asks for a Home Screen install in a Safari tab on iOS, which has no Push API', () => {
    expect(pushSupport({ standalone: safariTab, hasPushManager: false, permission: null })).toBe(
      'needsInstall',
    )
  })

  it('offers the switch in a Home Screen app that has not been asked yet', () => {
    expect(
      pushSupport({ standalone: homeScreenApp, hasPushManager: true, permission: 'default' }),
    ).toBe('available')
  })

  it('reports a refused permission, which only the system settings can undo', () => {
    expect(
      pushSupport({ standalone: homeScreenApp, hasPushManager: true, permission: 'denied' }),
    ).toBe('denied')
  })

  it('reports a browser without the Push API as unsupported', () => {
    expect(pushSupport({ standalone: otherBrowser, hasPushManager: false, permission: null })).toBe(
      'unsupported',
    )
  })

  it('offers the switch in a desktop browser with the Push API', () => {
    expect(
      pushSupport({ standalone: otherBrowser, hasPushManager: true, permission: 'granted' }),
    ).toBe('available')
  })
})
