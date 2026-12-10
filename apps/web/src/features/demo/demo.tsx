'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { clearAllData } from '@/db/clear'
import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { reportError } from '@/diagnostics/report'
import { localeSchema } from '@/i18n/locale'
import { deviceTimeZone } from '@/i18n/time-zone'
import { CloseIcon } from '@/ui/close-icon'
import { ConfirmButton } from '@/ui/confirm-button'
import { Pressable } from '@/ui/pressable'

import { canLoadDemo, demoLoadedAt, loadDemo } from './load'

const DISMISSED = 'demoOfferDismissed'

const readOffer = async () =>
  (await db.settings.get(DISMISSED)) === undefined && (await canLoadDemo(db))

/** Whether this device holds the sample data; undefined while it is read. */
export function useDemo(): boolean | undefined {
  return useLiveQuery(async () => (await demoLoadedAt(db)) !== null)
}

// The offer at the top of an empty Today (M7-01): one tap loads the sample,
// the cross hides the offer for good. Shown only while `canLoadDemo`, so it
// goes away by itself once the user logs anything of their own.
export function DemoOffer() {
  const t = useTranslations('demo')
  const locale = useLocale()
  const offered = useLiveQuery(readOffer)
  const [loading, setLoading] = useState(false)
  if (offered !== true) return null

  function load() {
    setLoading(true)
    loadDemo(db, {
      now: new Date(),
      timeZone: deviceTimeZone(),
      locale: localeSchema.catch('zh').parse(locale),
    }).then(
      () => {
        setLoading(false)
      },
      (reason: unknown) => {
        setLoading(false)
        reportError('unhandledrejection', reason)
      },
    )
  }

  return (
    <section
      aria-labelledby="demo-offer-heading"
      className="flex flex-col gap-12 rounded-group bg-surface p-16"
    >
      <div className="flex items-start gap-12">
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
      <Pressable
        onClick={load}
        disabled={loading}
        className="rounded-ctl bg-ink py-12 text-body font-semibold text-bg disabled:opacity-40"
      >
        {loading ? t('loading') : t('load')}
      </Pressable>
    </section>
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
