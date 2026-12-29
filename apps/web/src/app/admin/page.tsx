import type { Metadata } from 'next'

import { AdminPage } from '@/features/admin/admin-page'
import { pwaImageDir, startupImages } from '@/pwa/images'
import { admin, adminManifestFile } from '@/pwa/web-manifest'

export const metadata: Metadata = {
  title: admin.name,
  // Only the owner has an account for it, so no search result should lead here.
  robots: { index: false, follow: false },
  // An icon added from here opens this page, and looks unlike the app's (M2-21).
  manifest: `/${pwaImageDir}/${adminManifestFile}`,
  appleWebApp: {
    capable: true,
    title: admin.shortName,
    statusBarStyle: 'default',
    startupImage: startupImages,
  },
  icons: {
    icon: `/${pwaImageDir}/${admin.iconPrefix}icon-192.png`,
    apple: `/${pwaImageDir}/${admin.iconPrefix}apple-touch-icon.png`,
  },
}

export default function Page() {
  return <AdminPage />
}
