import type { MetadataRoute } from 'next'

import { pwaImageDir } from './images.ts'
import type { ThemeColors } from './theme-colors.ts'

/**
 * What an installed page is called and where it opens. The app and the admin
 * page (M2-21) are installed apart, so each has its own `start` and `id`; the
 * app's must never change, or an installed app counts as another one.
 */
interface Installed {
  start: '/' | '/admin'
  name: string
  shortName: string
  /** Before `icon-192.png` and `icon-512.png` in the image folder. */
  iconPrefix: '' | 'admin-'
}

export const app: Installed = {
  start: '/',
  name: 'Gainframe',
  shortName: 'Gainframe',
  iconPrefix: '',
}

export const admin: Installed = {
  start: '/admin',
  name: 'Gainframe Admin',
  // For launchers with less room; iOS shows `name` under the icon.
  shortName: 'GF Admin',
  iconPrefix: 'admin-',
}

/** The admin page's manifest, written by scripts/pwa-images.ts: Next.js makes one for the root only. */
export const adminManifestFile = 'admin.webmanifest'

export function webManifest(
  { start, name, shortName, iconPrefix }: Installed,
  { light }: ThemeColors,
): MetadataRoute.Manifest {
  const icon = (size: number) => ({
    src: `/${pwaImageDir}/${iconPrefix}icon-${String(size)}.png`,
    sizes: `${String(size)}x${String(size)}`,
    type: 'image/png',
  })
  return {
    id: start,
    name,
    short_name: shortName,
    start_url: start,
    // Each has the whole of its address (ADR-0014).
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: light.bg,
    theme_color: light.bg,
    icons: [
      { ...icon(192), purpose: 'any' },
      { ...icon(512), purpose: 'any' },
      { ...icon(512), purpose: 'maskable' },
    ],
  }
}
