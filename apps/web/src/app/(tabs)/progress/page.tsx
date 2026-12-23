'use client'

import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { JourneyCard } from '@/features/journey/journey-card'
import { KnownRow } from '@/features/known/known-row'
import { GainVerdictCard } from '@/features/progress/gain-verdict-card'
import { MeasurementCard } from '@/features/progress/measurement-card'
import { ProteinCard } from '@/features/progress/protein-card'
import { StrengthCard } from '@/features/progress/strength-card'
import { VolumeCard } from '@/features/progress/volume-card'
import { WeightSummary } from '@/features/progress/weight-summary'
import { StandingCard } from '@/features/standing/standing-card'
import { deviceTimeZone } from '@/i18n/time-zone'
import { BackLink } from '@/ui/back-link'
import { SettleGate } from '@/ui/settle-gate'
import { WideColumns } from '@/ui/wide-columns'

// Progress ("Progress charts" in docs/design-system.md): below Today, the
// "Since day one" card (M7-09), then one card per question: weight, whether the
// gain is muscle once something has been measured (M9-11), body measurements
// (M4-18), strength (M4-06), the place among powerlifters once a lift with
// norms has been done lately (M8-04), training volume by muscle (M4-08),
// protein and energy (M4-07) and what the app has learned (M9-01). The cards
// appear together once their reads have returned (`SettleGate`).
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
              <GainVerdictCard today={today} />
              <MeasurementCard today={today} />
              <StrengthCard />
              <StandingCard today={today} />
            </>
          }
          end={
            <>
              <VolumeCard />
              <ProteinCard />
              <KnownRow />
            </>
          }
        />
      </SettleGate>
    </main>
  )
}
