'use client'

import {
  displayWeight,
  domainConfig,
  type Exercise,
  fillFacts,
  localeSchema,
  type PlanSetAdvice,
  type PlateauVerdict,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { formatShortDay } from '@/features/history/dates'
import { setPendingQuestion } from '@/features/coach/pending'
import { useAiAccess } from '@/features/food/ai-access'
import { type ApplyPlanSets, PlanSets } from '@/features/plans/plan-sets'
import { formatSetWeight } from '@/features/workout/exercise-info'
import { Pressable, PressableLink } from '@/ui/pressable'

// The model's explanation of this plateau (M5-05), pulled from the server:
// the latest live analysis for the exercise and the same best workout, with
// text. Undefined while loading, null when there is none.
function usePlateauAnalysis(exerciseId: string, bestDate: string) {
  const read = useCallback(
    async () =>
      (
        await db.plateauAnalyses
          .where('exerciseId')
          .equals(exerciseId)
          .filter(
            (row) => row.deletedAt === null && row.bestDate === bestDate && row.analysis !== null,
          )
          .toArray()
      )
        .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .at(0) ?? null,
    [exerciseId, bestDate],
  )
  return useLiveQuery(read)
}

/**
 * The plateau card on the exercise page ("Plateau verdict" in
 * docs/design/progress.md): the one rule-based suggestion, why it was chosen,
 * the change to the current plan that makes it when it asks for more sets, the
 * button that starts a lighter week (M9-10) when it asks for one,
 * the model's explanation when the server has written one (M5-05), and the
 * best workout the lift has not passed since.
 */
export function PlateauCard({
  exerciseId,
  exerciseName,
  verdict,
  planSets,
  custom,
  onApplySets,
  onStartLighterWeek,
}: {
  exerciseId: string
  exerciseName: string
  verdict: PlateauVerdict
  // More sets as a change to the current plan; null for other suggestions and
  // when the plan has nowhere to add them.
  planSets: PlanSetAdvice | null
  custom: readonly Exercise[]
  onApplySets: ApplyPlanSets
  onStartLighterWeek: () => void
}) {
  const t = useTranslations('progress.strength.plateau')
  const tMuscle = useTranslations('muscle')
  const tWorkout = useTranslations('workout')
  const tLighterWeek = useTranslations('lighterWeek')
  const tCoach = useTranslations('coach')
  const locale = useLocale()
  const aiAccess = useAiAccess()
  const { plateau, advice, unit, bodyweight } = verdict
  const sets = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const weight = (kg: number) =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(displayWeight(kg, unit))} ${tWorkout(`unit.${unit}`)}`
  const { high, target } = domainConfig.muscleVolume.zones
  const weeks = Math.floor(plateau.days / 7)
  const percent = Math.round(
    (advice.kind === 'lighterWeek' ? advice.share : domainConfig.plateau.dropShare) * 100,
  )
  const { days } = domainConfig.lighterWeek

  let title: string
  let reason: string
  switch (advice.kind) {
    case 'moreSets':
      title = t('moreSets.title', { sets: advice.addSets, muscle: tMuscle(advice.muscle) })
      reason = t('moreSets.reason', {
        muscle: tMuscle(advice.muscle),
        sets: sets.format(advice.weeklySets),
        weeks,
        target,
      })
      break
    case 'lighterWeek':
      title = t('lighterWeek.title')
      reason =
        advice.muscle === null || advice.weeklySets === null
          ? t('lighterWeek.enoughNoMuscle', { percent, days })
          : t(`lighterWeek.${advice.reason}`, {
              muscle: tMuscle(advice.muscle),
              sets: sets.format(advice.weeklySets),
              weeks,
              high,
              percent,
              days,
            })
      break
    case 'harder':
      title = t('harder.title')
      reason =
        advice.muscle === null || advice.weeklySets === null
          ? t('harder.noMuscle', { reps: plateau.best.set.reps })
          : t('harder.reason', {
              muscle: tMuscle(advice.muscle),
              sets: sets.format(advice.weeklySets),
              weeks,
              reps: plateau.best.set.reps,
            })
      break
    case 'dropLoad':
      title = t('dropLoad.title', { weight: weight(advice.toKg) })
      reason = t('dropLoad.reason', {
        workouts: advice.workouts,
        reps: advice.repsMin,
        from: weight(advice.fromKg),
        percent,
      })
      break
  }

  // An analysis from before a break describes an earlier plateau at the same best.
  const latest = usePlateauAnalysis(exerciseId, plateau.best.localDate)
  const stored = latest && latest.localDate >= plateau.flatSince ? latest : null
  const language = localeSchema.catch('zh').parse(locale)
  const text = stored?.analysis?.[language]
  const facts = stored?.snapshot.facts ?? {}
  const why = text === undefined ? null : fillFacts(text.why, facts, language)
  const next = text === undefined ? null : fillFacts(text.next, facts, language)

  const best = plateau.best.set
  return (
    <section className="flex flex-col gap-8 rounded-group bg-surface p-16">
      <h2 className="text-label text-ink-2">{t('heading')}</h2>
      <p className="text-body font-semibold">{title}</p>
      <p className="text-body text-ink-2">{reason}</p>
      {planSets !== null && <PlanSets advice={planSets} custom={custom} onApply={onApplySets} />}
      {advice.kind === 'lighterWeek' && (
        <Pressable
          onClick={onStartLighterWeek}
          className="rounded-full bg-sunk px-16 py-12 text-body font-semibold text-ink"
        >
          {tLighterWeek('start')}
        </Pressable>
      )}
      {why !== null && next !== null && (
        <div className="flex flex-col gap-4 border-t border-line pt-12" data-testid="plateau-why">
          <p className="text-label text-ink-2">
            <span className="text-accent">{t('aiTag')}</span> {t('why')}
          </p>
          <p className="text-body">{why}</p>
          <p className="text-body text-ink-2">{next}</p>
        </div>
      )}
      <p className="num text-label text-ink-3">
        {t('basis', {
          date: formatShortDay(plateau.best.localDate, locale),
          set: `${bodyweight ? formatSetWeight(best.weightKg, unit, true, tWorkout('bodyweight')) : weight(best.weightKg)} × ${best.reps.toString()}`,
          count: plateau.workoutsSince,
        })}
      </p>
      {aiAccess === 'allowed' && (
        <PressableLink
          href="/coach"
          onClick={() => {
            setPendingQuestion(tCoach('starters.stalledLift', { exercise: exerciseName, weeks }))
          }}
          className="self-start rounded-full bg-sunk px-16 py-12 text-label font-semibold text-ink"
        >
          {tCoach('askAbout')}
        </PressableLink>
      )}
    </section>
  )
}
