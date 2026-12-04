'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { ApiRequestError, NotSignedInError } from '@/api/client'
import { reportError } from '@/diagnostics/report'
import { useBackup } from '@/features/account/use-backup'
import { api } from '@/sync/backup'
import { Pressable, PressableLink } from '@/ui/pressable'

import {
  currentPushSupport,
  currentSubscription,
  fetchServerKey,
  register,
  sendTest,
  turnOff,
  turnOn,
} from './notifications'

// Permission changes only through the prompt, which re-renders the card.
const noChanges = () => () => undefined

type Problem = 'offline' | 'unavailable' | 'failed'
type TestState = 'idle' | 'sending' | 'sent' | 'none' | Problem

// An expected failure becomes a line on the card; anything else is recorded
// for Diagnostics too. A failed request was recorded by the API client.
function problemOf(error: unknown): Problem {
  if (error instanceof ApiRequestError) {
    return error.code === 'notifications_unavailable' ? 'unavailable' : 'failed'
  }
  if (!navigator.onLine) return 'offline'
  if (!(error instanceof NotSignedInError)) reportError('unhandledrejection', error)
  return 'failed'
}

// "Lock-screen notifications" in Settings (M5-01). Main job: turn notifications on, one tap
// and the system prompt. Signed out, outside a Home Screen app on iOS, or with
// permission refused, the card says why and what to do instead of a switch.
export function NotificationsCard() {
  const t = useTranslations('notifications')
  const locale = useLocale()
  const backup = useBackup()
  const signedIn = backup !== undefined && backup.state !== 'signedOut' && backup.email !== null
  // Null while prerendering, which cannot know the browser. Read again on each
  // render, so a refusal at the prompt shows at once.
  const support = useSyncExternalStore(noChanges, currentPushSupport, () => null)
  // Undefined until the service worker answers.
  const [subscription, setSubscription] = useState<PushSubscription | null>()
  const [serverKey, setServerKey] = useState<Uint8Array<ArrayBuffer> | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [test, setTest] = useState<TestState>('idle')

  useEffect(() => {
    if (support !== 'available') return
    let current = true
    void currentSubscription().then((value) => {
      if (current) setSubscription(value)
    })
    return () => {
      current = false
    }
  }, [support])

  // The key is fetched ahead of the tap, so the tap can ask for permission at
  // once (Safari refuses a prompt that does not come straight from a gesture).
  useEffect(() => {
    if (api === null || !signedIn || subscription !== null || serverKey !== null) return
    let current = true
    fetchServerKey(api).then(
      (key) => {
        if (current) setServerKey(key)
      },
      (error: unknown) => {
        if (current) setProblem(problemOf(error))
      },
    )
    return () => {
      current = false
    }
  }, [signedIn, subscription, serverKey])

  // Registers an existing subscription again, for the account signed in now
  // and the language chosen now (the switch sits on the same page).
  useEffect(() => {
    if (api === null || !signedIn || subscription === undefined || subscription === null) return
    register(api, subscription, locale).catch((error: unknown) => {
      setProblem(problemOf(error))
    })
  }, [signedIn, subscription, locale])

  if (api === null || backup === undefined || support === null) return null
  const client = api
  const on = subscription !== null && subscription !== undefined

  function toggle() {
    setBusy(true)
    setProblem(null)
    setTest('idle')
    // The switch is enabled to turn on only once the key has arrived.
    const task = on
      ? turnOff(client, subscription).finally(() => {
          setSubscription(null)
        })
      : serverKey === null
        ? Promise.resolve()
        : turnOn(client, serverKey, locale).then(async (granted) => {
            if (granted) setSubscription(await currentSubscription())
          })
    task
      .catch((error: unknown) => {
        setProblem(problemOf(error))
      })
      .finally(() => {
        setBusy(false)
      })
  }

  function runTest() {
    setTest('sending')
    sendTest(client, { title: t('testTitle'), body: t('testBody') }).then(
      (sent) => {
        setTest(sent > 0 ? 'sent' : 'none')
      },
      (error: unknown) => {
        setTest(problemOf(error))
      },
    )
  }

  const blocked: string | null = !signedIn
    ? t('signedOut')
    : support === 'needsInstall'
      ? t('needsInstall')
      : support === 'unsupported'
        ? t('unsupported')
        : support === 'denied'
          ? t('denied')
          : null
  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      {blocked === null ? (
        <Pressable
          role="switch"
          aria-checked={on}
          disabled={busy || subscription === undefined || (!on && serverKey === null)}
          onClick={toggle}
          className="flex items-center justify-between gap-12 text-left"
        >
          <span className="flex flex-col">
            <span className="text-body text-ink">{t('title')}</span>
            <span className="text-label text-ink-3">{t('hint')}</span>
          </span>
          <span
            aria-hidden
            className={`flex h-28 w-40 shrink-0 items-center rounded-full p-4 ${on ? 'justify-end bg-accent' : 'justify-start bg-sunk'}`}
          >
            <span className="size-20 rounded-full bg-surface" />
          </span>
        </Pressable>
      ) : (
        <div className="flex flex-col">
          <h2 className="text-body text-ink">{t('title')}</h2>
          <p className="text-label text-ink-3">{blocked}</p>
        </div>
      )}
      {problem !== null && (
        <p role="status" className="text-label text-ink-2">
          {t(problem)}
        </p>
      )}
      {!signedIn && (
        <PressableLink
          href="/settings/sign-in"
          className="self-start rounded-full bg-sunk px-16 py-12 text-body text-ink"
        >
          {t('signIn')}
        </PressableLink>
      )}
      {blocked === null && on && (
        <div className="flex flex-col gap-8">
          <Pressable
            disabled={test === 'sending'}
            onClick={runTest}
            className="self-start rounded-full bg-sunk px-16 py-12 text-body text-ink disabled:text-ink-3"
          >
            {test === 'sending' ? t('testSending') : t('test')}
          </Pressable>
          {test !== 'idle' && test !== 'sending' && (
            <p role="status" className="text-label text-ink-2">
              {t(test === 'sent' ? 'testSent' : test === 'none' ? 'testNone' : test)}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
