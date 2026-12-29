'use client'

import type { AdminAccount, AdminChange, AdminOverview } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback, useEffect, useRef, useState } from 'react'

import { ApiRequestError } from '@/api/client'
import { ConnectionError } from '@/api/connection-error'
import { readAdminAuthConfig } from '@/auth/config'
import { describeError } from '@/diagnostics/error-log'
import { reportError } from '@/diagnostics/report'
import { formatTime } from '@/features/history/dates'
import { Button } from '@/ui/button'
import { PageHeader } from '@/ui/page-header'
import { WideColumns } from '@/ui/wide-columns'

import { AccountList, AiRequests } from './account-list'
import { AccountSheet } from './account-sheet'
import { AdminSignedOutError, changeAccount, readOverview } from './api'
import { endSession, finishAdminSignIn, readToken, startAdminSignIn } from './session'
import { TrafficCard } from './traffic-card'
import { UsageTiles } from './usage-tiles'

const config = readAdminAuthConfig()

// `left`: the owner signed out.
type SignedOutWhy = 'fresh' | 'left' | 'failed' | 'expired'

type View =
  | { step: 'loading' }
  | { step: 'signedOut'; why: SignedOutWhy; reason?: string | null }
  | { step: 'unreadable'; reason: string | null }
  | { step: 'open'; overview: AdminOverview }

const REASON_MAX = 160

/**
 * What went wrong, in the error's own words, or null for a lost connection.
 * The page shows it: added to a home screen it has storage of its own, and no
 * way to Diagnostics.
 */
function reasonOf(error: unknown): string | null {
  if (error instanceof ConnectionError) return null
  const { message } = describeError(error)
  return error instanceof ApiRequestError && error.requestId !== null
    ? `${message} (${error.requestId})`
    : message.slice(0, REASON_MAX)
}

/** Records a failed sign-in and says why. */
function signInFailed(error: unknown): View {
  reportError('api', error)
  return { step: 'signedOut', why: 'failed', reason: reasonOf(error) }
}

/** What the page shows when a read or a change threw. */
function viewAfter(error: unknown): View {
  if (error instanceof AdminSignedOutError) return { step: 'signedOut', why: 'expired' }
  reportError('api', error)
  return { step: 'unreadable', reason: reasonOf(error) }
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
      return signInFailed(error)
    }
  }
  return readToken() === null ? { step: 'signedOut', why: 'fresh' } : load()
}

function Reason({ text }: { text: string | null | undefined }) {
  const t = useTranslations('admin')
  if (text === null || text === undefined) return null
  return <p className="text-label text-ink-3 wrap-anywhere">{t('reason', { text })}</p>
}

function SignedOut({
  why,
  reason,
  onFailed,
}: {
  why: SignedOutWhy
  reason: string | null | undefined
  onFailed: (error: unknown) => void
}) {
  const t = useTranslations('admin.signIn')
  if (config === null) return <p className="text-body text-ink-2">{t('unavailable')}</p>
  return (
    <section aria-label={t('heading')} className="flex flex-col gap-16">
      <div className="flex flex-col gap-8">
        <h2 className="text-section">{t('heading')}</h2>
        <p className="text-body text-ink-2">{t('text')}</p>
      </div>
      {why !== 'fresh' && (
        <p
          role={why === 'left' ? 'status' : 'alert'}
          className={`text-label ${why === 'left' ? 'text-ink-2' : 'text-short'}`}
        >
          {t(why)}
        </p>
      )}
      <Reason text={reason} />
      <Button
        kind="main"
        onClick={() => {
          startAdminSignIn(config).catch((error: unknown) => {
            onFailed(error)
          })
        }}
      >
        {t('action')}
      </Button>
      <p className="text-label text-ink-3">{t('ends')}</p>
    </section>
  )
}

function Unreadable({ reason, onRetry }: { reason: string | null; onRetry: () => void }) {
  const t = useTranslations('admin.unreadable')
  return (
    <section
      role="alert"
      aria-label={t('heading')}
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <h2 className="text-body font-semibold">{t('heading')}</h2>
      <p className="text-body text-ink-2">{t('text')}</p>
      <Reason text={reason} />
      <Button kind="second" onClick={onRetry}>
        {t('retry')}
      </Button>
    </section>
  )
}

function Overview({
  overview,
  onAccount,
  onView,
}: {
  overview: AdminOverview
  onAccount: (account: AdminAccount) => void
  onView: (view: View) => void
}) {
  const { days, databaseBytes, ai, accounts, asOf } = overview
  const [open, setOpen] = useState(false)
  // Kept while the sheet leaves, so that it is seen leaving with its content.
  const [openId, setOpenId] = useState<string | null>(null)
  const [failedId, setFailedId] = useState<string | null>(null)
  // Changes go out one at a time, in the order of the taps. The first stays in
  // the queue until its answer is dealt with.
  const queue = useRef<{ id: string; change: AdminChange }[]>([])
  const account = accounts.find(({ id }) => id === openId)

  // An error does not say whether the server made the change (its answer may be
  // what was lost), so the page reads the settings again and drops what waits.
  const sendQueue = async () => {
    for (let next = queue.current[0]; next !== undefined; next = queue.current[0]) {
      try {
        await changeAccount(next.id, next.change)
        queue.current.shift()
      } catch (error) {
        const view = viewAfter(error)
        onView(view.step === 'signedOut' ? view : await load())
        setFailedId(next.id)
        queue.current = []
      }
    }
  }

  const change = (before: AdminAccount, change: AdminChange) => {
    setFailedId(null)
    // Turning AI on answers an open request too.
    const shown =
      'aiRequest' in change
        ? { aiRequestedAt: null }
        : 'aiAllowed' in change
          ? { ...change, aiRequestedAt: null }
          : change
    onAccount({ ...before, ...shown })
    queue.current.push({ id: before.id, change })
    if (queue.current.length === 1) void sendQueue()
  }

  const openAccount = (id: string) => {
    setOpenId(id)
    setFailedId(null)
    setOpen(true)
  }

  return (
    <>
      <AiRequests accounts={accounts} onOpen={openAccount} />
      <WideColumns
        start={
          <>
            <TrafficCard days={days} />
            <UsageTiles databaseBytes={databaseBytes} ai={ai} />
          </>
        }
        end={<AccountList accounts={accounts} asOf={asOf} onOpen={openAccount} />}
      />
      {account !== undefined && (
        <AccountSheet
          key={account.id}
          open={open}
          asOf={asOf}
          account={account}
          failed={failedId === account.id}
          onClose={() => {
            setOpen(false)
          }}
          onChange={(next) => {
            change(account, next)
          }}
        />
      )}
    </>
  )
}

/**
 * The owner's page: how the app is doing, and what each account may use
 * (ADR-0013). It stands apart from the app: nothing on it leads there, and
 * signing out ends at its own sign-in.
 */
export function AdminPage() {
  const t = useTranslations('admin')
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
        title={t('title')}
        line={open ? t('asOf', { time: formatTime(view.overview.asOf, locale) }) : undefined}
        action={
          (open || view.step === 'unreadable') && (
            <Button
              kind="quiet"
              size="small"
              onClick={() => {
                endSession()
                setView({ step: 'signedOut', why: 'left' })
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
      {view.step === 'signedOut' && (
        <SignedOut
          why={view.why}
          reason={view.reason}
          onFailed={(error) => {
            setView(signInFailed(error))
          }}
        />
      )}
      {view.step === 'unreadable' && (
        <Unreadable
          reason={view.reason}
          onRetry={() => {
            setView({ step: 'loading' })
            void load().then(setView)
          }}
        />
      )}
      {open && <Overview overview={view.overview} onAccount={setAccount} onView={setView} />}
    </main>
  )
}
