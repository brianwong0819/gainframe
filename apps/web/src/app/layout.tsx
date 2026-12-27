import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'

import { PersistOnLaunch } from '@/db/persist-on-launch'
import { TimeZoneOnLaunch } from '@/db/time-zone-on-launch'
import { I18nProvider } from '@/i18n/i18n-provider'
import { pwaImageDir, startupImages } from '@/pwa/images'
import { LaunchScreen } from '@/pwa/launch-screen'
import { ServiceWorker } from '@/pwa/service-worker'
import { loadThemeColors } from '@/pwa/theme-colors'
import { release } from '@/release'
import { martianMono } from '@/styles/fonts'
import { MotionProvider } from '@/ui/motion-provider'

import en from '../../messages/en.json'
import zh from '../../messages/zh.json'

import '@/styles/globals.css'

const colors = loadThemeColors()

// Search results and link previews. The export writes one page for both
// languages, so the text carries the pitch of the intro page in both.
const description = `${en.about.pitch} ${zh.about.pitch}`

export const metadata: Metadata = {
  title: 'Gainframe',
  description,
  // The address people are given; it redirects to the host.
  metadataBase: new URL('https://gainframe.pages.dev'),
  openGraph: {
    type: 'website',
    siteName: 'Gainframe',
    title: zh.about.title,
    description,
    images: [{ url: '/about/film.jpg', width: 1600, height: 900, alt: en.about.filmLabel }],
  },
  twitter: { card: 'summary_large_image' },
  // Home-screen launch on iOS: full screen, the status bar over --bg (via
  // theme-color below) and a splash screen per device size and colour scheme.
  appleWebApp: {
    capable: true,
    title: 'Gainframe',
    statusBarStyle: 'default',
    startupImage: startupImages,
  },
  icons: { icon: `/${pwaImageDir}/icon-192.png`, apple: `/${pwaImageDir}/apple-touch-icon.png` },
  // Lets anyone (and later the diagnostics screen) read which build is live.
  other: { release },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Content may extend under the notch and home indicator; globals.css pads by the safe areas.
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: colors.light.bg },
    { media: '(prefers-color-scheme: dark)', color: colors.dark.bg },
  ],
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The export renders the default locale; I18nProvider updates `lang` on the device.
    <html lang="zh-Hans" className={martianMono.variable}>
      <body>
        <div className="status-bar-fill" aria-hidden />
        <I18nProvider>
          <MotionProvider>
            {children}
            <LaunchScreen />
          </MotionProvider>
        </I18nProvider>
        <ServiceWorker />
        <PersistOnLaunch />
        <TimeZoneOnLaunch />
      </body>
    </html>
  )
}
