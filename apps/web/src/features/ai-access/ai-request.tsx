'use client'

import { toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { NotSignedInError } from '@/api/client'
import { ConnectionError } from '@/api/connection-error'
import type { DeviceAiAccess } from '@/db/ai-access'
import { db } from '@/db/client'
import { reportError } from '@/diagnostics/report'
import { formatShortDay } from '@/features/history/dates'
import { deviceTimeZone } from '@/i18n/time-zone'
import { api } from '@/sync/backup'
import { Button, ButtonLink } from '@/ui/button'

import { syncAiAccess } from './server'

type Problem = 'signIn' | 'offline' | 'failed'

function problemOf(error: unknown): Problem {
  if (error instanceof NotSignedInError) return 'signIn'
  if (error instanceof ConnectionError || !navigator.onLine) return 'offline'
  reportError('api', error)
  return 'failed'
}

/**
 * Where a user without AI stands and the one step they can take: sign in, ask,
 * or wait for the owner's answer. A request opens nothing by itself (M6-08).
 */
export function AiRequest({ access }: { access: Exclude<DeviceAiAccess, { state: 'allowed' }> }) {
  const t = useTranslations('aiAccess')
  const locale = useLocale()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const day = (instant: string) => formatShortDay(toLocalDate(instant, deviceTimeZone()), locale)

  const ask = async () => {
    setBusy(true)
    setProblem(null)
    try {
      if (api === null) throw new NotSignedInError(false)
      await syncAiAccess(db, api, 'POST')
    } catch (error) {
      setProblem(problemOf(error))
    } finally {
      setBusy(false)
    }
  }

  if (access.state === 'requested' || access.state === 'declined') {
    return (
      <div role="status" className="flex flex-col gap-4">
        <p className="text-body font-semibold">{t(`${access.state}.title`)}</p>
        <p className="text-label text-ink-2">
          {access.state === 'requested'
            ? t('requested.body', { day: day(access.requestedAt) })
            : t('declined.body', { day: day(access.askAgainAt) })}
        </p>
      </div>
    )
  }
  const signIn = access.state === 'signedOut' || problem === 'signIn'
  return (
    <div className="flex flex-col gap-12">
      <p className="text-label text-ink-2">{t(signIn ? 'signInFirst' : 'why')}</p>
      {problem !== null && problem !== 'signIn' && (
        <p role="alert" className="text-label text-short">
          {t(problem)}
        </p>
      )}
      {signIn ? (
        <ButtonLink kind="main" href="/settings/sign-in">
          {t('signIn')}
        </ButtonLink>
      ) : (
        <Button
          kind="main"
          busy={busy}
          onClick={() => {
            void ask()
          }}
        >
          {t(busy ? 'asking' : 'ask')}
        </Button>
      )}
    </div>
  )
}
