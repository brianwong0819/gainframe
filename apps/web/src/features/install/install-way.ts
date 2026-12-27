// How this browser puts the app on the home screen (M7-40). Neither iOS nor a
// web page's own APIs say which steps apply, so the user agent decides.
//   safariMenu   iPhone Safari 27 and later: page menu left of the address, then Share
//   safariMore   iPhone Safari 26: "⋯" right of the address, then Share
//   share        a Share button in the bar: earlier Safari, iPad, Chrome on iOS
//   chromeMenu   Android browsers: "⋮", then install
//   openSafari   an app's built-in browser on iOS, or another browser there
//   openChrome   an app's built-in browser on Android, or Firefox, whose menu differs
//   computer     anything else: the app is made for a phone
export type InstallWay =
  'safariMenu' | 'safariMore' | 'share' | 'chromeMenu' | 'openSafari' | 'openChrome' | 'computer'

// Browsers inside other apps that also call themselves Safari or Chrome.
const IN_APP = /FBAN|FBAV|Instagram|LinkedInApp|MicroMessenger|WhatsApp|\bLine\/|TikTok|musical_ly/

// Browsers on iOS with menus of their own; some send Safari's "Version/" too.
const OTHER_ON_IOS = /FxiOS|EdgiOS|DuckDuckGo|Ddg\/|OPiOS|OPT\/|GSA\/|YaBrowser/

export function installWay({
  userAgent,
  maxTouchPoints,
}: {
  userAgent: string
  maxTouchPoints: number
}): InstallWay {
  if (userAgent.includes('Android')) {
    return IN_APP.test(userAgent) || /; wv\)|Firefox\//.test(userAgent)
      ? 'openChrome'
      : 'chromeMenu'
  }
  const iPhone = /iPhone|iPod/.test(userAgent)
  // Safari on iPad calls itself a Mac; no Mac has a touch screen.
  const iPad = userAgent.includes('iPad') || (userAgent.includes('Macintosh') && maxTouchPoints > 1)
  if (!iPhone && !iPad) return 'computer'
  // A built-in browser leaves out the "Safari/" that every real browser ends in.
  if (IN_APP.test(userAgent) || OTHER_ON_IOS.test(userAgent) || !userAgent.includes('Safari/'))
    return 'openSafari'
  if (userAgent.includes('CriOS/')) return 'share'
  // From Safari 26 on, the user agent's iOS version stands still at 18; only
  // "Version/" tells the release.
  const release = /Version\/(\d+)/.exec(userAgent)?.[1]
  if (release === undefined) return 'openSafari'
  if (iPad || Number(release) < 26) return 'share'
  return Number(release) === 26 ? 'safariMore' : 'safariMenu'
}
