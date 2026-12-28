'use client'

import type { AdminAccount, AdminChange, AdminOverview } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'

import { readAdminAuthConfig } from '@/auth/config'
import { reportError } from '@/diagnostics/report'
import { formatTime } from '@/features/history/dates'
import { Button } from '@/ui/button'
import { PageHeader } from '@/ui/page-header'
import { WideColumns } from '@/ui/wide-columns'

import { AccountList } from './account-list'
import { AccountSheet } from './account-sheet'
import { AdminSignedOutError, changeAccount, readOverview } from './api'
import { endSession, finishAdminSignIn, readToken, startAdminSignIn } from './session'
import { TrafficCard } from './traffic-card'
import { UsageTiles } from './usage-tiles'

const config = readAdminAuthConfig()

type View =
  | { step: 'loading' }
  | { step: 'signedOut'; why: 'fresh' | 'failed' | 'expired' }
  | { step: 'unreadable' }
  | { step: 'open'; overview: AdminOverview }

/** What the page shows when a read or a change threw. */
function viewAfter(error: unknown): View {
  if (error instanceof AdminSignedOutError) return { step: 'signedOut', why: 'expired' }
  reportError('api', error)
  return { step: 'unreadable' }
}

async function load(): Promise<View> {
  try {
    return { step: 'open', overview: await readOverview() }
  } catch (error) {
    return viewAfter(error)
  }
}

// Finishes a redirect back from Cognito, if this is one. The code leaves the
// address first, so that neither a reload nor React's second run of an effect
// spends it twice.
async function arrive(): Promise<View> {
  const params = new URLSearchParams(window.location.search)
  if (params.has('code') || params.has('error')) {
    window.history.replaceState(null, '', window.location.pathname)
    if (config === null) return { step: 'signedOut', why: 'failed' }
    try {
      await finishAdminSignIn(config, params)
    } catch (error) {
      reportError('api', error)
      return { step: 'signedOut', why: 'failed' }
    }
  }
  return readToken() === null ? { step: 'signedOut', why: 'fresh' } : load()
}

function SignedOut({ why }: { why: 'fresh' | 'failed' | 'expired' }) {
  const t = useTranslations('admin.signIn')
  const [leaving, setLeaving] = useState(false)
  if (config === null) return <p className="text-body text-ink-2">{t('unavailable')}</p>
  return (
    <section aria-label={t('heading')} className="flex flex-col gap-16">
      <div className="flex flex-col gap-8">
        <h2 className="text-section">{t('heading')}</h2>
        <p className="text-body text-ink-2">{t('text')}</p>
      </div>
      {why !== 'fresh' && (
        <p role="alert" className="text-label text-short">
          {t(why)}
        </p>
      )}
      <Button
        kind="main"
        busy={leaving}
        onClick={() => {
          setLeaving(true)
          startAdminSignIn(config).catch((error: unknown) => {
            reportError('api', error)
            setLeaving(false)
          })
        }}
      >
        {t('action')}
      </Button>
      <p className="text-label text-ink-3">{t('ends')}</p>
    </section>
  )
}

function Unreadable({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('admin.unreadable')
  return (
    <section
      role="alert"
      aria-label={t('heading')}
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <h2 className="text-body font-semibold">{t('heading')}</h2>
      <p className="text-body text-ink-2">{t('text')}</p>
      <Button kind="second" onClick={onRetry}>
        {t('retry')}
      </Button>
    </section>
  )
}

function Overview({
  overview,
  onAccount,
  onSignedOut,
}: {
  overview: AdminOverview
  onAccount: (account: AdminAccount) => void
  onSignedOut: (view: View) => void
}) {
  const { days, databaseBytes, ai, accounts, asOf } = overview
  const [open, setOpen] = useState(false)
  // Kept while the sheet leaves, so that it is seen leaving with its content.
  const [openId, setOpenId] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  // One change at a time: a second one sent beside it could arrive first.
  const saving = useRef(false)
  const account = accounts.find(({ id }) => id === openId)

  const change = async (before: AdminAccount, change: AdminChange) => {
    if (saving.current) return
    saving.current = true
    setFailed(false)
    onAccount({ ...before, ...change })
    try {
      await changeAccount(before.id, change)
    } catch (error) {
      onAccount(before)
      setFailed(true)
      const view = viewAfter(error)
      if (view.step === 'signedOut') onSignedOut(view)
    } finally {
      saving.current = false
    }
  }

  return (
    <>
      <WideColumns
        start={
          <>
            <TrafficCard days={days} />
            <UsageTiles databaseBytes={databaseBytes} ai={ai} />
          </>
        }
        end={
          <AccountList
            accounts={accounts}
            asOf={asOf}
            onOpen={(id) => {
              setOpenId(id)
              setFailed(false)
              setOpen(true)
            }}
          />
        }
      />
      {account !== undefined && (
        <AccountSheet
          key={account.id}
          open={open}
          asOf={asOf}
          account={account}
          failed={failed}
          onClose={() => {
            setOpen(false)
          }}
          onChange={(next) => {
            void change(account, next)
          }}
        />
      )}
    </>
  )
}

/** The owner's page: how the app is doing, and what each account may use (ADR-0013). */
export function AdminPage() {
  const t = useTranslations('admin')
  const tToday = useTranslations('today')
  const locale = useLocale()
  const [view, setView] = useState<View>({ step: 'loading' })

  useEffect(() => {
    void arrive().then(setView)
  }, [])

  const setAccount = useCallback((account: AdminAccount) => {
    setView((current) =>
      current.step === 'open'
        ? {
            step: 'open',
            overview: {
              ...current.overview,
              accounts: current.overview.accounts.map((other) =>
                other.id === account.id ? account : other,
              ),
            },
          }
        : current,
    )
  }, [])

  const open = view.step === 'open'
  return (
    <main className={`flex flex-col gap-20 ${open ? 'wide-page' : ''}`}>
      <PageHeader
        back={{ href: '/', label: tToday('title') }}
        title={t('title')}
        line={open ? t('asOf', { time: formatTime(view.overview.asOf, locale) }) : undefined}
        action={
          (open || view.step === 'unreadable') && (
            <Button
              kind="quiet"
              size="small"
              onClick={() => {
                endSession()
                setView({ step: 'signedOut', why: 'fresh' })
              }}
            >
              {t('signOut')}
            </Button>
          )
        }
      />
      {view.step === 'loading' && (
        <p role="status" className="text-body text-ink-2">
          {t('loading')}
        </p>
      )}
      {view.step === 'signedOut' && <SignedOut why={view.why} />}
      {view.step === 'unreadable' && (
        <Unreadable
          onRetry={() => {
            setView({ step: 'loading' })
            void load().then(setView)
          }}
        />
      )}
      {open && <Overview overview={view.overview} onAccount={setAccount} onSignedOut={setView} />}
    </main>
  )
}
