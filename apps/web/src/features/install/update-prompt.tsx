'use client'

import { useTranslations } from 'next-intl'
import { useSyncExternalStore } from 'react'

import { workoutSession } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { useBackup } from '@/features/account/use-backup'
import { appUpdate } from '@/pwa/update'
import { Button } from '@/ui/button'

const notWaiting = () => false
const loadInWorkout = async () => (await workoutSession.findActive()) !== undefined

// "A new version is ready", on Today. Updating reloads the page, so the prompt
// stays hidden while a workout is in progress; it reappears once it is finished.
// It also gives way to the backup card when that card asks for the same update.
export function UpdatePrompt() {
  const inWorkout = useLiveQuery(loadInWorkout)
  const backup = useBackup()
  if (inWorkout !== false || backup === undefined || backup.state === 'update') return null
  return <UpdateCard />
}

/** The card itself, once a new version waits; for a page with nothing that a reload could lose. */
export function UpdateCard() {
  const t = useTranslations('update')
  const waiting = useSyncExternalStore(appUpdate.subscribe, appUpdate.isWaiting, notWaiting)
  if (!waiting) return null
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-12 rounded-group bg-surface p-16"
    >
      <span className="flex flex-col">
        <span className="text-body text-ink">{t('title')}</span>
        <span className="text-label text-ink-3">{t('hint')}</span>
      </span>
      <Button
        kind="second"
        size="small"
        onClick={() => {
          appUpdate.apply(navigator.serviceWorker, () => {
            window.location.reload()
          })
        }}
        className="shrink-0"
      >
        {t('apply')}
      </Button>
    </div>
  )
}
