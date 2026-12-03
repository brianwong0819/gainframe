'use client'

import { useTranslations } from 'next-intl'

import { ProteinCard } from '@/features/progress/protein-card'
import { StrengthCard } from '@/features/progress/strength-card'
import { VolumeCard } from '@/features/progress/volume-card'
import { WeightSummary } from '@/features/progress/weight-summary'
import { BackLink } from '@/ui/back-link'
import { WideColumns } from '@/ui/wide-columns'

// Progress ("Progress charts" in docs/design-system.md): below Today, one card
// per question: weight, strength (M4-06), training volume by muscle (M4-08)
// and protein (M4-07).
export default function ProgressPage() {
  const t = useTranslations('progress')
  const tToday = useTranslations('today')
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/" label={tToday('title')} />
        <h1 className="text-title">{t('title')}</h1>
      </header>
      <WideColumns
        start={
          <>
            <WeightSummary />
            <StrengthCard />
          </>
        }
        end={
          <>
            <VolumeCard />
            <ProteinCard />
          </>
        }
      />
    </main>
  )
}
