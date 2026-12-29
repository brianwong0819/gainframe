'use client'

import {
  displayWeight,
  domainConfig,
  type Exercise,
  fillFacts,
  localeSchema,
  type PlanSetAdvice,
  type PlateauVerdict,
  type WeightUnit,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useCallback } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { formatShortDay } from '@/features/history/dates'
import { setPendingQuestion } from '@/features/coach/pending'
import { useAiAccess } from '@/features/ai-access/use-ai-access'
import { type ApplyPlanSets, PlanSets } from '@/features/plans/plan-sets'
import { formatSetWeight } from '@/features/workout/exercise-info'
import { keepTogether } from '@/i18n/keep-together'
import { Button, ButtonLink } from '@/ui/button'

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

function useWeightText(unit: WeightUnit) {
  const tWorkout = useTranslations('workout')
  const locale = useLocale()
  return (kg: number) =>
    `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(displayWeight(kg, unit))} ${tWorkout(`unit.${unit}`)}`
}

/** The one suggestion of a plateau in a few words, also on Today's stalled-lift card. */
export function useAdviceTitle({ advice, unit }: Pick<PlateauVerdict, 'advice' | 'unit'>): string {
  const t = useTranslations('progress.strength.plateau')
  const tMuscle = useTranslations('muscle')
  const weight = useWeightText(unit)
  switch (advice.kind) {
    case 'moreSets':
      return t('moreSets.title', { sets: advice.addSets, muscle: tMuscle(advice.muscle) })
    case 'lighterWeek':
      return t('lighterWeek.title')
    case 'harder':
      return t('harder.title')
    case 'dropLoad':
      return t('dropLoad.title', { weight: weight(advice.toKg) })
  }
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
  const weight = useWeightText(unit)
  const title = useAdviceTitle(verdict)
  const { high, target } = domainConfig.muscleVolume.zones
  const weeks = Math.floor(plateau.days / 7)
  const percent = Math.round(
    (advice.kind === 'lighterWeek' ? advice.share : domainConfig.plateau.dropShare) * 100,
  )
  const { days } = domainConfig.lighterWeek

  let reason: string
  switch (advice.kind) {
    case 'moreSets':
      reason = t('moreSets.reason', {
        muscle: tMuscle(advice.muscle),
        sets: sets.format(advice.weeklySets),
        weeks,
        target,
      })
      break
    case 'lighterWeek':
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
      <p className="text-body text-ink-2">{keepTogether(reason)}</p>
      {planSets !== null && <PlanSets advice={planSets} custom={custom} onApply={onApplySets} />}
      {advice.kind === 'lighterWeek' && (
        <Button kind="second" onClick={onStartLighterWeek}>
          {tLighterWeek('start')}
        </Button>
      )}
      {why !== null && next !== null && (
        <div className="flex flex-col gap-4 border-t border-line pt-12" data-testid="plateau-why">
          <p className="text-label text-ink-2">
            <span className="text-accent">{t('aiTag')}</span> {t('why')}
          </p>
          <p className="text-body">{keepTogether(why)}</p>
          <p className="text-body text-ink-2">{keepTogether(next)}</p>
        </div>
      )}
      <p className="num text-label text-ink-3">
        {keepTogether(
          t('basis', {
            date: formatShortDay(plateau.best.localDate, locale),
            set: `${bodyweight ? formatSetWeight(best.weightKg, unit, true, tWorkout('bodyweight')) : weight(best.weightKg)} × ${best.reps.toString()}`,
            count: plateau.workoutsSince,
          }),
        )}
      </p>
      {aiAccess?.state === 'allowed' && (
        <ButtonLink
          kind="second"
          size="small"
          href="/coach"
          onClick={() => {
            setPendingQuestion(tCoach('starters.stalledLift', { exercise: exerciseName, weeks }))
          }}
          className="self-start"
        >
          {tCoach('askAbout')}
        </ButtonLink>
      )}
    </section>
  )
}
