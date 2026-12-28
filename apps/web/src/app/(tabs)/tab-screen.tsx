import type { ReactNode } from 'react'

import { PageHeader } from '@/ui/page-header'

// The shared frame of a tab screen, with an optional line under the title
// (Today's date) and an optional control beside it (Today's settings
// link). A tab switch swaps screens at once (bw's call after the M1-03 iPhone
// check; `TabScreens`); only the tab bar animates.
export function TabScreen({
  title,
  subtitle,
  action,
  wide = false,
  children,
}: {
  title: string
  subtitle?: string | undefined
  action?: ReactNode
  /** Its cards stand in two columns on a wide screen (`WideColumns`). */
  wide?: boolean
  children?: ReactNode
}) {
  return (
    <main className={`${wide ? 'wide-page ' : ''}flex flex-col gap-20`}>
      <PageHeader title={title} line={subtitle} action={action} />
      {children}
    </main>
  )
}
