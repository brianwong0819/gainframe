import type { MetadataRoute } from 'next'

import { loadThemeColors } from '@/pwa/theme-colors'
import { app, webManifest } from '@/pwa/web-manifest'

export const dynamic = 'force-static'

export default function manifest(): MetadataRoute.Manifest {
  return webManifest(app, loadThemeColors())
}
