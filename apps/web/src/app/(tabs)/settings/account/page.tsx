'use client'

import { useTranslations } from 'next-intl'

import { Account } from '@/features/account/account'
import { PageHeader } from '@/ui/page-header'

export default function AccountPage() {
  const t = useTranslations('settings')
  const tAccount = useTranslations('account')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/settings', label: t('title') }} title={tAccount('title')} />
      <Account />
    </main>
  )
}
