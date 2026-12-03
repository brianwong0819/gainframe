'use client'

import { useEffect } from 'react'

import { reportError } from '../diagnostics/report'
import { deviceTimeZone } from '../i18n/time-zone'

import { db, repositories } from './client'
import { recordTimeZone } from './profile'

// Mounted once in the root layout: keeps the profile's time zone that of this
// device whenever the app opens or comes back to the foreground (M5-01).
export function TimeZoneOnLaunch() {
  useEffect(() => {
    const record = () => {
      if (document.visibilityState !== 'visible') return
      recordTimeZone(db, repositories, deviceTimeZone()).catch((error: unknown) => {
        reportError('unhandledrejection', error)
      })
    }
    record()
    document.addEventListener('visibilitychange', record)
    return () => {
      document.removeEventListener('visibilitychange', record)
    }
  }, [])
  return null
}
