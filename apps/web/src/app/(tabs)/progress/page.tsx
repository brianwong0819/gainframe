'use client'

import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { JourneyCard } from '@/features/journey/journey-card'
import { MeasurementCard } from '@/features/progress/measurement-card'
import { ProteinCard } from '@/features/progress/protein-card'
import { StrengthCard } from '@/features/progress/strength-card'
import { VolumeCard } from '@/features/progress/volume-card'
import { WeightSummary } from '@/features/progress/weight-summary'
import { deviceTimeZone } from '@/i18n/time-zone'
import { BackLink } from '@/ui/back-link'
import { SettleGate } from '@/ui/settle-gate'
import { WideColumns } from '@/ui/wide-columns'

// Progress ("Progress charts" in docs/design-system.md): below Today, the
// "Since day one" card (M7-09), then one card per question: weight, body
// measurements (M4-18), strength (M4-06), training volume by muscle (M4-08)
// and protein (M4-07). The cards appear together once their reads have
// returned (`SettleGate`).
export default function ProgressPage() {
  const t = useTranslations('progress')
  const tToday = useTranslations('today')
  const [today] = useState<LocalDate>(() => toLocalDate(new Date().toISOString(), deviceTimeZone()))
  return (
    <main className="flex flex-col gap-20">
      <header className="flex flex-col gap-8">
        <BackLink href="/" label={tToday('title')} />
        <h1 className="text-title">{t('title')}</h1>
      </header>
      <SettleGate>
        <JourneyCard />
        <WideColumns
          start={
            <>
              <WeightSummary />
              <MeasurementCard today={today} />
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
      </SettleGate>
    </main>
  )
}
