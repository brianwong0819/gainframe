'use client'

import { Button } from '@/ui/button'
import { useTranslations } from 'next-intl'

// Asks before completing a set ahead of the round in progress. Cancelling
// writes nothing, so a running rest carries on.
export function AheadConfirm({
  body,
  resting,
  onConfirm,
  onCancel,
}: {
  body: string
  resting: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const t = useTranslations('workout')
  return (
    <div className="flex flex-col gap-20">
      <div className="flex flex-col gap-8 text-body text-ink-2">
        <p>{body}</p>
        {resting && <p>{t('aheadRest')}</p>}
      </div>
      <div className="flex flex-col gap-8">
        <Button kind="main" onClick={onCancel}>
          {t('aheadCancel')}
        </Button>
        <Button kind="second" onClick={onConfirm}>
          {t('aheadConfirm')}
        </Button>
      </div>
    </div>
  )
}
