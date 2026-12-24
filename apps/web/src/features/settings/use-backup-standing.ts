import { useBackup } from '@/features/account/use-backup'
import { useDemo } from '@/features/demo/demo'
import { backupStanding } from '@/sync/view'

// The backup status with what the data page may claim; undefined while either
// is loading, so no sentence shows before it is known to be true.
export function useBackupStanding() {
  const backup = useBackup()
  const sample = useDemo()
  if (backup === undefined || sample === undefined) return undefined
  const signedIn = backup.state !== 'signedOut'
  const { pending, lastSyncAt } = backup
  return {
    backup,
    signedIn,
    standing: backupStanding({ sample, signedIn, pending, lastSyncAt }),
  }
}
