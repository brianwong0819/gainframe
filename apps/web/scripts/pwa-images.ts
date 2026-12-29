import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { pwaImageDir, renderPwaImages } from '../src/pwa/images.ts'
import { loadThemeColors } from '../src/pwa/theme-colors.ts'
import { admin, adminManifestFile, webManifest } from '../src/pwa/web-manifest.ts'

// Renders the app icons and splash screens, and writes the admin page's
// manifest, into public/pwa/ (git-ignored).
const dir = path.join('public', pwaImageDir)
mkdirSync(dir, { recursive: true })
const colors = loadThemeColors()
for (const { file, png } of renderPwaImages(colors)) {
  writeFileSync(path.join(dir, file), png)
}
writeFileSync(path.join(dir, adminManifestFile), JSON.stringify(webManifest(admin, colors)))
