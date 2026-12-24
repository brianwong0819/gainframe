'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { clearAllData } from '@/db/clear'
import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { reportError } from '@/diagnostics/report'
import { localeSchema } from '@/i18n/locale'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Mark } from '@/pwa/mark-svg'
import { CloseIcon } from '@/ui/close-icon'
import { ConfirmButton } from '@/ui/confirm-button'
import { Pressable, PressableLink } from '@/ui/pressable'
import { useOpenPage } from '@/ui/use-open-page'

import { canLoadDemo, demoLoadedAt, loadDemo } from './load'

const DISMISSED = 'demoOfferDismissed'

const readOffer = async () =>
  (await db.settings.get(DISMISSED)) === undefined && (await canLoadDemo(db))

const readDemoLoaded = async () => (await demoLoadedAt(db)) !== null

/** Whether this device holds the sample data; undefined while it is read. */
export function useDemo(): boolean | undefined {
  return useLiveQuery(readDemoLoaded)
}

/**
 * Loads the sample on this device, then calls `onLoaded`. A failure is
 * reported to Diagnostics and leaves `failed` set, so the button can say so.
 */
function useLoadDemo(onLoaded: () => void) {
  const locale = useLocale()
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  function load() {
    setLoading(true)
    setFailed(false)
    loadDemo(db, {
      now: new Date(),
      timeZone: deviceTimeZone(),
      locale: localeSchema.catch('zh').parse(locale),
    }).then(
      () => {
        setLoading(false)
        onLoaded()
      },
      (reason: unknown) => {
        setLoading(false)
        setFailed(true)
        reportError('unhandledrejection', reason)
      },
    )
  }

  return { load, loading, failed }
}

// The welcome at the top of an empty Today (M7-01, M7-11): a first-time,
// signed-out device leads with the intro page (/about), so a newcomer sees
// what the app does before an empty screen; one tap still loads the sample
// directly. The cross hides it for good. Shown only while `canLoadDemo`, so
// it goes away by itself once the user logs anything of their own, and never
// shows on a signed-in device.
export function DemoOffer({ onLoaded }: { onLoaded: () => void }) {
  const t = useTranslations('demo')
  const offered = useLiveQuery(readOffer)
  const { load, loading, failed } = useLoadDemo(onLoaded)
  if (offered !== true) return null

  return (
    <section
      aria-labelledby="demo-offer-heading"
      className="flex flex-col gap-16 rounded-group bg-surface p-16"
    >
      <div className="flex items-start gap-12">
        <Mark className="about-mark shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <h2 id="demo-offer-heading" className="text-body font-semibold text-ink">
            {t('offerTitle')}
          </h2>
          <p className="text-label text-ink-2">{t('offerText')}</p>
        </div>
        <Pressable
          aria-label={t('dismiss')}
          onClick={() => {
            void db.settings.put({ key: DISMISSED, value: 'true' })
          }}
          className="-m-12 shrink-0 rounded-ctl p-12 text-ink-3"
        >
          <CloseIcon />
        </Pressable>
      </div>
      <div className="flex flex-col gap-8">
        <PressableLink
          href="/about"
          className="flex justify-center rounded-ctl bg-ink py-12 text-body font-semibold text-bg"
        >
          {t('intro')}
        </PressableLink>
        <Pressable
          onClick={load}
          disabled={loading}
          className="rounded-ctl bg-sunk py-12 text-body font-semibold text-ink disabled:opacity-40"
        >
          {loading ? t('loading') : t('load')}
        </Pressable>
      </div>
      {failed && <p className="text-label text-ink-2">{t('loadFailed')}</p>}
    </section>
  )
}

/** What this device can do with the sample: load it, open it, or neither, because it holds the user's own records. */
type DemoState = 'offer' | 'loaded' | 'own'

const readDemoState = async (): Promise<DemoState> => {
  if ((await demoLoadedAt(db)) !== null) return 'loaded'
  return (await canLoadDemo(db)) ? 'offer' : 'own'
}

// The intro page's main button (M7-02): on an empty device it loads the
// sample and opens Today in one tap; with the sample loaded it opens Today;
// on a device with the user's own records it only opens the app and says why,
// so the sample never mixes with real data. It waits for the device's state
// before it can be tapped (L-026).
export function DemoTry() {
  const t = useTranslations('demo')
  const openPage = useOpenPage()
  const state = useLiveQuery(readDemoState)
  const { load, loading, failed } = useLoadDemo(() => {
    openPage('/')
  })
  const button = 'flex justify-center rounded-ctl bg-ink py-12 text-body font-semibold text-bg'

  return (
    <div className="flex flex-col gap-8">
      {state === 'offer' || state === undefined ? (
        <Pressable
          opensPage
          onClick={load}
          disabled={state === undefined || loading}
          className={`${button} disabled:opacity-40`}
        >
          {loading ? t('loading') : t('try')}
        </Pressable>
      ) : (
        <PressableLink href="/" className={button}>
          {state === 'loaded' ? t('openSample') : t('openApp')}
        </PressableLink>
      )}
      <p className="text-label text-ink-2">
        {failed ? t('loadFailed') : state === 'own' ? t('ownRecords') : t('tryText')}
      </p>
    </div>
  )
}

// What the sample is, and the way out: clearing the device, which then
// reopens at Today as on a first launch. `reason` adds why a screen waits for
// it (sign-in).
export function DemoNotice({ reason }: { reason?: string }) {
  const t = useTranslations('demo')
  const demo = useDemo()
  const [failed, setFailed] = useState(false)
  if (demo !== true) return null

  function clear() {
    setFailed(false)
    clearAllData(db).then(
      () => {
        window.location.replace('/')
      },
      (error: unknown) => {
        setFailed(true)
        reportError('unhandledrejection', error)
      },
    )
  }

  return (
    <section
      aria-labelledby="demo-notice-heading"
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
      data-testid="demo-notice"
    >
      <div className="flex flex-col gap-4">
        <h2 id="demo-notice-heading" className="text-body font-semibold text-ink">
          {t('bannerTitle')}
        </h2>
        <p className="text-label text-ink-2">{reason ?? t('bannerText')}</p>
      </div>
      <ConfirmButton label={t('clear')} confirmLabel={t('clearConfirm')} onConfirm={clear} />
      {failed && <p className="text-label text-ink-2">{t('clearFailed')}</p>}
    </section>
  )
}
