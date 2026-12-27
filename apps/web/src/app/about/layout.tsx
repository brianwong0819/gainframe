import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import zh from '../../../messages/zh.json'

export const metadata: Metadata = {
  title: zh.about.title,
  // Resolved against `metadataBase`, the short link, so that search results show
  // it instead of the host it redirects to ("Routing" in docs/architecture.md).
  alternates: { canonical: '/about' },
}

export default function AboutLayout({ children }: { children: ReactNode }) {
  return children
}
