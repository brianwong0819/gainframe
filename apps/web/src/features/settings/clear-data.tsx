'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { BackupAction, BackupText } from '@/features/account/backup-summary'
import { backUpNow } from '@/features/account/use-backup'
import { useOnline } from '@/features/account/use-online'
import { clearAllData } from '@/db/clear'
import { db } from '@/db/client'
import { reportError } from '@/diagnostics/report'
import { Button } from '@/ui/button'
import { ConfirmButton } from '@/ui/confirm-button'
import { Group } from '@/ui/group'

import { useBackupStanding } from './use-backup-standing'

// "Clear all data": resets the device to a first launch without deleting and
// reinstalling the Home Screen app. The language choice lives in localStorage
// and is kept. After clearing, the app reloads at Today so no screen keeps
// state read from the old rows. Signed in, only this device is cleared: the
// session stays and the next sync downloads the account's records again
// ("Accounts and backup"). The words say only what is known (M2-12): changes
// not yet backed up are named first, with a way to back them up, or to export
// them when the server refused them (M2-13). Clearing always takes two taps and
// is never refused.
export function ClearData() {
  const t = useTranslations('dataBackup')
  const status = useBackupStanding()
  const online = useOnline()
  const [failed, setFailed] = useState(false)
  if (status === undefined) return null
  const { backup, signedIn, standing } = status
  const count = backup.pending
  const unsaved = standing === 'never' || standing === 'waiting'
  const onlyRefused = count > 0 && backup.sending === 0

  function clear() {
    setFailed(false)
    clearAllData(db, { keepSession: signedIn }).then(
      () => {
        window.location.replace('/')
      },
      (reason: unknown) => {
        setFailed(true)
        reportError('unhandledrejection', reason)
      },
    )
  }

  const all = { title: null, label: t('clearAll'), confirmLabel: t('clearConfirm') }
  const device = {
    label: t('clearDevice'),
    confirmLabel: t('clearConfirm'),
  }
  const losing = {
    title: t('clearPendingTitle', { count }),
    label: t('clearPendingAnyway', { count }),
    confirmLabel: t('clearPendingConfirm', { count }),
  }
  const { title, hint, label, confirmLabel } = {
    sample: { ...all, hint: t('clearSampleHint') },
    signedOut: { ...all, hint: t('clearHint') },
    never: {
      ...(count > 0 ? losing : { ...device, title: t('clearNeverTitle') }),
      hint: t('clearNeverHint'),
    },
    waiting: { ...losing, hint: t(onlyRefused ? 'clearRefusedHint' : 'clearPendingHint') },
    backedUp: { ...device, title: t('clearDevice'), hint: t('clearDeviceHint') },
  }[standing]

  return (
    <Group heading={t('clear')}>
      <div className="flex flex-col gap-12 rounded-group bg-surface p-16">
        {title !== null && <p className="text-body font-semibold text-ink">{title}</p>}
        <p className="text-label text-ink-2">{hint}</p>
        {unsaved &&
          (backup.state === 'expired' || backup.state === 'update' ? (
            <>
              {/* An outdated app may have no button yet, so say why. */}
              {backup.state === 'update' && <BackupText backup={backup} />}
              <BackupAction backup={backup} kind="second" />
            </>
          ) : onlyRefused ? null : (
            <>
              <Button kind="second" onClick={backUpNow} disabled={!online}>
                {t('backUpFirst')}
              </Button>
              {!online && <p className="text-label text-ink-3">{t('backUpOffline')}</p>}
            </>
          ))}
        <ConfirmButton label={label} confirmLabel={confirmLabel} onConfirm={clear} />
        {failed && <p className="text-label text-ink-2">{t('clearFailed')}</p>}
      </div>
    </Group>
  )
}
