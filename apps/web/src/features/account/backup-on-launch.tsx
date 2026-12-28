'use client'

import { useEffect } from 'react'

import { db } from '@/db/client'
import { estimateKeptPhotos } from '@/features/food/photo-queue'
import { startBackup } from '@/sync/backup'

// Runs the backup triggers while the app is open (src/sync/backup.ts). The
// photos kept while offline are estimated after each backup.
export function BackupOnLaunch() {
  useEffect(() => startBackup((api) => estimateKeptPhotos(db, api)), [])
  return null
}
