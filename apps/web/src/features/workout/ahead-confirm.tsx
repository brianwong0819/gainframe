'use client'

import { useTranslations } from 'next-intl'

import { Pressable } from '@/ui/pressable'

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
      <Pressable
        onClick={onCancel}
        className="rounded-ctl bg-ink py-12 text-body font-semibold text-bg"
      >
        {t('aheadCancel')}
      </Pressable>
      <Pressable
        onClick={onConfirm}
        className="rounded-ctl bg-sunk py-12 text-body font-semibold text-ink"
      >
        {t('aheadConfirm')}
      </Pressable>
    </div>
  )
}
