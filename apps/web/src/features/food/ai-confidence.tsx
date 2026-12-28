'use client'

import type { EstimateAiRaw } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { Tag } from '@/ui/tag'

const confidenceTone = { high: 'accent', medium: 'plain', low: 'short' } as const

// An estimated item's source tag and the model's confidence as a pill, so the
// level never reads as part of the label ("Confirm screen" in
// docs/design/food.md). Shared by the confirm screen and the meal sheet.
export function AiConfidence({ confidence }: { confidence: EstimateAiRaw['confidence'] }) {
  const t = useTranslations('estimate')
  return (
    <span className="flex items-center gap-4 text-label text-ink-3">
      <span className="text-accent">{t('aiTag')}</span>
      {t('confidenceLabel')}
      <Tag tone={confidenceTone[confidence]}>{t(`confidence.${confidence}`)}</Tag>
    </span>
  )
}
