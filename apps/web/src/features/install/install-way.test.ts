import { describe, expect, it } from 'vitest'

import { installWay } from './install-way'

const iPhone = (rest: string) =>
  `Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ${rest}`
const android = (device: string, rest = '') =>
  `Mozilla/5.0 (Linux; Android 16; ${device}) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36${rest}`
const mac =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Safari/605.1.15'

const way = (userAgent: string, maxTouchPoints = 5) => installWay({ userAgent, maxTouchPoints })

describe('installWay', () => {
  it('tells the Safari releases apart by "Version/", not by the frozen iOS version', () => {
    expect(way(iPhone('Version/27.1 Mobile/15E148 Safari/604.1'))).toBe('safariMenu')
    expect(way(iPhone('Version/26.0 Mobile/15E148 Safari/604.1'))).toBe('safariMore')
    expect(way(iPhone('Version/18.5 Mobile/15E148 Safari/604.1'))).toBe('share')
  })

  it('gives Chrome on iPhone the Share button and sends other browsers there to Safari', () => {
    expect(way(iPhone('CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1'))).toBe('share')
    expect(way(iPhone('FxiOS/146.0 Mobile/15E148 Safari/605.1.15'))).toBe('openSafari')
    expect(way(iPhone('Version/27.0 EdgiOS/143.0 Mobile/15E148 Safari/604.1'))).toBe('openSafari')
  })

  it("sends an app's built-in browser to a real one", () => {
    expect(way(iPhone('Mobile/15E148 [LinkedInApp]/9.31'))).toBe('openSafari')
    expect(way(iPhone('Version/27.0 Mobile/15E148 Safari/604.1 Instagram 410.0'))).toBe(
      'openSafari',
    )
    expect(way(android('Pixel 10; wv'))).toBe('openChrome')
    expect(way(android('Pixel 10', ' [FBAN/EMA;FBAV/480.0]'))).toBe('openChrome')
  })

  it('knows an Android browser, an iPad that calls itself a Mac, and a computer', () => {
    expect(way(android('K'))).toBe('chromeMenu')
    expect(way('Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0')).toBe(
      'openChrome',
    )
    expect(way(mac)).toBe('share')
    expect(way(mac, 0)).toBe('computer')
  })
})
