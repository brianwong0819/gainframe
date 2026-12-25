'use client'

import { builtInExerciseCues, exerciseLogType } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { Chevron } from '@/ui/chevron'
import { StrengthStandingSection } from '@/features/standing/standing'
import { PressableLink } from '@/ui/pressable'
import { SettleGate } from '@/ui/settle-gate'

import { customCues, formatRest, type LibraryEntry } from './library'
import { MuscleMap, roleLevels } from './muscle-map'
import { useBestSets } from './use-best-sets'

// The detail of an exercise: where it works and how it is set up, a link to
// its strength chart once it has been done, where a competition lift stands
// among powerlifters (M8-03), then the caller's actions
// (`children`). A custom exercise has no mechanic, and cues only when the user
// or the exercise lookup gave it some.
export function ExerciseDetail({
  exercise,
  children,
}: {
  exercise: LibraryEntry
  children?: ReactNode
}) {
  const t = useTranslations('exerciseDetail')
  const tMuscle = useTranslations('muscle')
  const tEquipment = useTranslations('equipment')
  const tLogType = useTranslations('logType')
  const logType = exerciseLogType(exercise)
  const locale = useLocale()
  const bestSets = useBestSets()
  const done = bestSets?.has(exercise.id) ?? false
  const cues = exercise.custom
    ? customCues(exercise.cues, locale)
    : (builtInExerciseCues(exercise.id)?.[locale] ?? [])
  const primary = tMuscle(exercise.muscle)
  const { secondaryMuscles } = exercise
  const secondary =
    secondaryMuscles.length > 0
      ? secondaryMuscles.map((muscle) => tMuscle(muscle)).join(t('separator'))
      : t('none')
  const rows = [
    { label: t('primary'), value: primary },
    { label: t('secondary'), value: secondary },
    { label: t('equipment'), value: tEquipment(exercise.equipment) },
    ...(logType === 'weight_reps' ? [] : [{ label: t('logType'), value: tLogType(logType) }]),
    // Compound or isolation says nothing about a cardio bout.
    ...(exercise.custom || logType === 'cardio'
      ? []
      : [{ label: t('mechanic'), value: t(exercise.mechanic) }]),
  ]

  // The gate shows the detail once its reads return, so the standing does not
  // push the link and the actions down under a finger.
  return (
    <SettleGate ready={bestSets !== undefined}>
      <div className="flex flex-col gap-20">
        <div className="flex flex-col items-center gap-12 px-20">
          <div className="flex w-full flex-col gap-12">
            <MuscleMap
              levels={roleLevels(exercise.muscle, secondaryMuscles)}
              label={t('mapLabel', { primary, secondary })}
            />
            <p className="flex justify-around text-label text-ink-3" aria-hidden>
              <span>{t('front')}</span>
              <span>{t('back')}</span>
            </p>
          </div>
        </div>
        {cues.length > 0 && (
          <section className="flex flex-col gap-8" aria-label={t('cues')}>
            <h3 className="text-label text-ink-3">{t('cues')}</h3>
            <ol className="flex flex-col gap-8">
              {cues.map((cue, index) => (
                <li key={cue} className="flex gap-12 text-body text-ink">
                  <span className="num pt-4 text-label text-ink-3" aria-hidden>
                    {(index + 1).toString()}
                  </span>
                  {cue}
                </li>
              ))}
            </ol>
          </section>
        )}
        <dl className="flex flex-col">
          {rows.map(({ label, value }) => (
            <div
              key={label}
              className="flex items-baseline justify-between gap-12 border-t border-line py-12 first:border-t-0"
            >
              <dt className="text-label text-ink-2">{label}</dt>
              <dd className="text-right text-body text-ink">{value}</dd>
            </div>
          ))}
          {/* Cardio starts no rest timer, so it has no rest to show. */}
          {logType !== 'cardio' && (
            <div className="flex items-baseline justify-between gap-12 border-t border-line py-12">
              <dt className="text-label text-ink-2">{t('rest')}</dt>
              <dd className="num text-body text-ink">{formatRest(exercise.defaultRestS)}</dd>
            </div>
          )}
        </dl>
        <StrengthStandingSection exerciseId={exercise.id} className="border-t border-line pt-16" />
        {done && (
          <PressableLink
            href={`/progress/exercise#${exercise.id}`}
            className="-mt-8 flex items-center justify-between gap-12 border-t border-line py-12 text-body font-medium text-ink"
          >
            {t(logType === 'weight_reps' ? 'progress' : 'progressTimed')}
            <span className="text-ink-3">
              <Chevron direction="right" />
            </span>
          </PressableLink>
        )}
        {children}
      </div>
    </SettleGate>
  )
}
