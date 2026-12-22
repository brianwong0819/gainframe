'use client'

import { domainConfig, recentRecords, summarizeWeek } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'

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
import { WeeklyReportCard } from '@/features/progress/weekly-report-card'
import { useWorkoutOverview } from '@/features/workout/next-workout'
import { RecentRecords } from '@/features/workout/recent-records'
import { TodayWorkout } from '@/features/workout/today-workout'
import { WeekCard } from '@/features/workout/week-card'
import { UpdatePrompt } from '@/pwa/update-prompt'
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
// loaded (M7-01), last week's report until it is put away (M5-06), the day's protein
// (with the foods that would fill the gap), the
// workout to do now as one row, a muscle group left under-trained, body
// weight with a suggested energy target when the trend is off, this week and
// the latest records. On a wide screen the day's tasks and the trends take a
// column each. The cards appear together once their reads have returned
// (`SettleGate`), not one by one.
export default function TodayPage() {
  const t = useTranslations('today')
  const locale = useLocale()
  const overview = useWorkoutOverview()
  const planSets = usePlanSets()
  return (
    <TabScreen
      title={t('title')}
      subtitle={overview && formatDay(overview.today, locale)}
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
        <DemoOffer />
        <DemoNotice />
        {overview && (
          <WideColumns
            start={
              <>
                <WeeklyReportCard today={overview.today} />
                <TodayProteinCard trained={trainedToday(overview.history, overview.today)} />
                <TodayWorkout overview={overview} />
                <LowMuscleCard today={overview.today} onApplySets={planSets.apply} />
              </>
            }
            end={
              <>
                <WeightCard />
                <EnergyCalibrationCard today={overview.today} suggestionOnly />
                <ProgressRow />
                <CoachRow />
                {overview.history.length === 0 ? (
                  <p className="text-body text-ink-2">{t('empty')}</p>
                ) : (
                  <WeekCard
                    week={summarizeWeek(overview.history, overview.today)}
                    today={overview.today}
                  />
                )}
                <RecentRecords
                  records={recentRecords(overview.history, domainConfig.recentRecords)}
                  custom={overview.custom}
                />
                <SignInCard />
              </>
            }
          />
        )}
        {planSets.toast}
        {process.env.NEXT_PUBLIC_DEV_PAGES === '1' && (
          <nav aria-label="Dev pages" className="flex flex-col">
            {devPages.map((page) => (
              <Link key={page.href} href={page.href} className="py-12 text-body text-accent">
                {page.label}
              </Link>
            ))}
          </nav>
        )}
      </SettleGate>
    </TabScreen>
  )
}
