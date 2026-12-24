'use client'

import { useTranslations } from 'next-intl'

import { SignIn } from '@/features/account/sign-in'
import { PageHeader } from '@/ui/page-header'

export default function SignInPage() {
  const t = useTranslations('settings')
  const tSignIn = useTranslations('signIn')
  return (
    <main className="flex flex-col gap-20">
      <PageHeader back={{ href: '/settings', label: t('title') }} title={tSignIn('title')} />
      <SignIn />
    </main>
  )
}
