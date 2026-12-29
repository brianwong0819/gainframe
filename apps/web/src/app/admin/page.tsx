import type { Metadata } from 'next'

import { AdminPage } from '@/features/admin/admin-page'

export const metadata: Metadata = {
  title: 'Gainframe Admin',
  // Only the owner has an account for it, so no search result should lead here.
  robots: { index: false },
  // The app's manifest would make an icon added from here open the app.
  manifest: null,
}

export default function Page() {
  return <AdminPage />
}
