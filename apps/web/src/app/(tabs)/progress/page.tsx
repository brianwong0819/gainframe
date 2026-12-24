'use client'

import { type LocalDate, toLocalDate } from '@gainframe/shared'
import { useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'

import { JourneyCard } from '@/features/journey/journey-card'
import { KnownRow } from '@/features/known/known-row'
import { GainSummary } from '@/features/progress/gain-verdict-card'
import { MeasurementCard } from '@/features/progress/measurement-card'
import { ReportsRow } from '@/features/progress/past-reports'
import { ProteinCard } from '@/features/progress/protein-card'
import { StrengthCard } from '@/features/progress/strength-card'
import { VolumeCard } from '@/features/progress/volume-card'
import { WeightSummary } from '@/features/progress/weight-summary'
import { StandingRows } from '@/features/standing/standing-rows'
import { deviceTimeZone } from '@/i18n/time-zone'
import { BackLink } from '@/ui/back-link'
import { SettleGate } from '@/ui/settle-gate'
import { WideColumns } from '@/ui/wide-columns'

// Progress ("Progress charts" in docs/design/progress.md): below Today, the
// "Since day one" card (M7-09), then three headed parts (M7-18). Body: weight,
// and the measurements led by whether the gain is muscle (M4-18, M9-11).
// Training: strength with the place among powerlifters at its foot (M4-06,
// M8-04) and volume by muscle (M4-08). Food: protein and energy (M4-07). A
// card of rows closes the page: the weekly reports (M5-08) and what the app has
// learned (M9-01). The cards appear together once their reads have returned
// (`SettleGate`).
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
            <Part title={t('sections.body')}>
              <WeightSummary />
              <MeasurementCard today={today} summary={<GainSummary today={today} />} />
            </Part>
          }
          end={
            <>
              <Part title={t('sections.training')}>
                <StrengthCard footer={<StandingRows today={today} />} />
                <VolumeCard />
              </Part>
              <Part title={t('sections.food')}>
                <ProteinCard />
              </Part>
              <section className="flex flex-col rounded-group bg-surface px-16">
                <ReportsRow />
                <KnownRow />
              </section>
            </>
          }
        />
      </SettleGate>
    </main>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-12">
      <h2 className="text-section">{title}</h2>
      {children}
    </div>
  )
}
