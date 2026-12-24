import { useTranslations } from 'next-intl'
import { useEffect, useEffectEvent } from 'react'

import { api } from '@/sync/backup'

import { createRestAlarmSender, watchRestAlarm } from './rest-alarm'
import type { NextSet } from './rest-timer'

// One sender for the app, so its requests stay in order across screens.
export const sendRestAlarm = createRestAlarmSender(api)

// Keeps the lock-screen alert in step with the rest; it names the next set.
export function useRestAlarm(restEndsAt: string | null, nextSet: NextSet | null) {
  const t = useTranslations('workout')
  const alarmBody =
    nextSet === null
      ? t('restAlarmBodyAny')
      : t('restAlarmBody', { name: nextSet.name, set: nextSet.text })
  // Read when the alert is sent, so editing the next set does not restart the watch.
  const alarmMessage = useEffectEvent(() => ({ title: t('restOver'), body: alarmBody }))
  useEffect(() => {
    if (restEndsAt === null) {
      void sendRestAlarm({ endsAt: null })
      return
    }
    return watchRestAlarm(sendRestAlarm, restEndsAt, () => alarmMessage())
  }, [restEndsAt])
}
