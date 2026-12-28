import type { Metadata } from 'next'

import { AdminPage } from '@/features/admin/admin-page'

// Only the owner has an account for it, so no search result should lead here.
export const metadata: Metadata = { robots: { index: false } }

export default function Page() {
  return <AdminPage />
}
