'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import type { WorkoutSummaryState } from '@/db/workout-summary'
import { WeightCard } from '@/features/body/weight-card'
import { BackupCard, BackupStatus } from '@/features/account/backup-status'
import { SignInCard } from '@/features/account/sign-in-card'
import { CoachRow } from '@/features/coach/coach-row'
import { DemoNotice, DemoOffer } from '@/features/demo/demo'
import { formatDay } from '@/features/history/dates'
import { TodayProteinCard } from '@/features/food/today-protein-card'
import { SettingsLink } from '@/features/settings/settings-link'
import { usePlanSets } from '@/features/plans/plan-sets'
import { EnergyCalibrationCard } from '@/features/progress/energy-calibration-card'
import { LowMuscleCard } from '@/features/progress/low-muscle-card'
import { ProgressRow } from '@/features/progress/progress-row'
import { StalledLiftCard } from '@/features/progress/stalled-lift-card'
import { WeeklyReportRow } from '@/features/progress/weekly-report-row'
import { useWorkoutOverview } from '@/features/workout/next-workout'
import { TodayWorkout } from '@/features/workout/today-workout'
import { useToday } from '@/i18n/use-today'
import { UpdatePrompt } from '@/features/install/update-prompt'
import { NO_BREAK_SPACE } from '@/ui/no-break-space'
import { PressableLink } from '@/ui/pressable'
import { SettleGate } from '@/ui/settle-gate'
import { WideColumns } from '@/ui/wide-columns'

import { TabScreen } from './tab-screen'

// Dev builds only; English because these are developer tools outside the i18n
// catalogues (see next.config.ts).
const devPages = [
  { href: '/dev/rest-timer', label: 'Rest timer test' },
  { href: '/dev/kitchen-sink', label: 'Kitchen sink' },
  { href: '/dev/database', label: 'Local database' },
] as const

// Today's finished workouts for the protein card: the latest one's plan day
// name (history is newest first) and the completed sets of all of them.
function trainedToday(history: WorkoutSummaryState[], today: string) {
  const workouts = history.filter(({ workout }) => workout.localDate === today)
  const latest = workouts[0]
  if (latest === undefined) return undefined
  return {
    dayName: latest.dayName,
    sets: workouts.flatMap(({ summary }) => summary.exercises.flatMap(({ sets }) => sets)),
  }
}

// Today: the sample data's offer on an empty device or its notice once
// loaded (M7-01), the day's protein (with the foods that would fill the gap),
// the workout to do now as one row, at most one suggestion (a muscle group
// left under-trained, else a stalled lift, else a new energy target), body weight as one row, and
// one card of rows to last week's report, Progress and the coach (M7-18). On a
// wide screen the day's tasks and the rest take a column each. The cards appear together once their reads have returned
// (`SettleGate`), not one by one. Loading the sample opens the page anew, so
// its cards wait for each other again instead of moving as each reads the
// sample (L-114). So does the first look on a new day, whose cards each read
// their own date.
export function TodayScreen() {
  const today = useToday()
  const [samplesLoaded, setSamplesLoaded] = useState(0)
  return (
    <Today
      key={`${today} ${samplesLoaded.toString()}`}
      onSampleLoaded={() => {
        setSamplesLoaded((count) => count + 1)
      }}
    />
  )
}

function Today({ onSampleLoaded }: { onSampleLoaded: () => void }) {
  const t = useTranslations('today')
  const locale = useLocale()
  const overview = useWorkoutOverview()
  const planSets = usePlanSets()
  return (
    <TabScreen
      wide
      title={t('title')}
      // The line keeps its place while the date loads, or the buttons beside it move.
      subtitle={overview ? formatDay(overview.today, locale) : NO_BREAK_SPACE}
      action={
        <div className="flex items-center gap-4">
          <BackupStatus />
          <SettingsLink />
        </div>
      }
    >
      <SettleGate ready={overview !== undefined}>
        <BackupCard />
        <UpdatePrompt />
        <DemoOffer onLoaded={onSampleLoaded} />
        <DemoNotice />
        {overview && (
          <WideColumns
            start={
              <>
                <TodayProteinCard trained={trainedToday(overview.history, overview.today)} />
                <TodayWorkout overview={overview} />
                <LowMuscleCard
                  today={overview.today}
                  onApplySets={planSets.apply}
                  otherwise={(lowMuscle) => (
                    <StalledLiftCard
                      today={overview.today}
                      lowMuscle={lowMuscle}
                      otherwise={<EnergyCalibrationCard today={overview.today} suggestionOnly />}
                    />
                  )}
                />
              </>
            }
            end={
              <>
                <WeightCard />
                <section className="flex flex-col rounded-group bg-surface px-16">
                  <WeeklyReportRow today={overview.today} />
                  <ProgressRow />
                  <CoachRow />
                </section>
                {overview.history.length === 0 && (
                  <p className="text-body text-ink-2">{t('empty')}</p>
                )}
                <SignInCard />
              </>
            }
          />
        )}
        {planSets.toast}
        {process.env.NEXT_PUBLIC_DEV_PAGES === '1' && (
          <nav aria-label="Dev pages" className="flex flex-col">
            {devPages.map((page) => (
              <PressableLink
                key={page.href}
                href={page.href}
                className="py-12 text-body text-accent"
              >
                {page.label}
              </PressableLink>
            ))}
          </nav>
        )}
      </SettleGate>
    </TabScreen>
  )
}
