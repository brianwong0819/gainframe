'use client'

import {
  dailyProteinG,
  dailyWeights,
  domainConfig,
  measuredMaintenance,
  type ProteinMode,
  proteinModeSchema,
  toLocalDate,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { db, repositories } from '@/db/client'
import { liveRows } from '@/db/live-rows'
import {
  applyEstimate,
  type CalculatorAnswers,
  changeTargets,
  currentProfile,
  latestBodyFat,
  latestBodyMetric,
  saveDetails,
  type StoredTargets,
} from '@/db/profile'
import { useLiveQuery } from '@/db/use-live-query'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Button } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { SegmentedControl } from '@/ui/segmented-control'
import { Sheet } from '@/ui/sheet'
import { Stepper } from '@/ui/stepper'

import { formatShortDay } from '../history/dates'
import { TargetCalculator } from './target-calculator'
import { parseKcalTarget, parseProteinPerKg, parseProteinTarget } from './targets'

const { startProteinG, startKcal, proteinStepG, kcalStep, proteinPerKg } = domainConfig.targets
const { start } = domainConfig.estimate

// What the steppers show until the first change stores a profile.
const UNSTORED: StoredTargets = {
  proteinMode: 'fixed',
  proteinValue: startProteinG,
  kcalTarget: startKcal,
}

const readSheet = async () => {
  const [profile, weighIn, bodyFat, metrics, meals, items, corrections] = await Promise.all([
    currentProfile(db),
    latestBodyMetric(db),
    latestBodyFat(db),
    liveRows(db.bodyMetrics),
    liveRows(db.meals),
    liveRows(db.mealItems),
    db.factCorrections.toArray(),
  ])
  const answers: Omit<CalculatorAnswers, 'birthYear'> & { birthYear: number | null } = {
    sex: profile?.sex ?? 'male',
    birthYear: profile?.birthYear ?? null,
    heightCm: profile?.heightCm ?? start.heightCm,
    weightKg: weighIn?.weightKg ?? start.weightKg,
    activityLevel: profile?.activityLevel ?? 'moderate',
    phase: profile?.phase ?? 'bulk',
  }
  return {
    answers,
    stored: profile ?? null,
    weightKg: weighIn?.weightKg,
    // The maintenance energy "What it knows about you" shows (M9-04).
    maintenance: measuredMaintenance({
      today: toLocalDate(new Date().toISOString(), profile?.timeZone ?? deviceTimeZone()),
      weights: dailyWeights(metrics),
      meals,
      items,
      corrections,
    }),
    bodyFat:
      bodyFat?.bodyFatPct == null
        ? null
        : { pct: bodyFat.bodyFatPct, localDate: bodyFat.localDate },
  }
}

const tenth = (value: number) => Math.round(value * 10) / 10

// The stored protein target in the other mode, at the latest weight, so that
// switching modes keeps today's grams.
function convert(target: StoredTargets, mode: ProteinMode, weightKg: number): number {
  const grams = dailyProteinG(target, weightKg) ?? startProteinG
  if (mode === 'fixed') return grams
  return Math.min(proteinPerKg.max, Math.max(proteinPerKg.min, tenth(grams / weightKg)))
}

// The protein and energy targets the Food tab and Today measure against,
// opened from the day card and from Settings. Each change is saved at once; until the first one
// the steppers show where most lifters start, and nothing is stored, so a
// button takes those figures as they are (M7-92). Protein is grams a day, or, once there is a weigh-in, grams per kg of body weight.
export function TargetsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('targets')
  const tCalculator = useTranslations('calculator')
  const locale = useLocale()
  const [calculating, setCalculating] = useState(false)
  const sheet = useLiveQuery(readSheet)
  const year = new Date().getFullYear()
  // Once shown, the button stays: leaving at the first step would move the
  // steppers under the finger.
  const [offered, setOffered] = useState(false)
  if (sheet !== undefined && sheet.stored === null && !offered) setOffered(true)
  const shown: StoredTargets = sheet?.stored ?? UNSTORED
  // Nothing is written before the stored targets are read (L-026). A change is
  // worked out from the targets as stored when it is saved, not as shown.
  const save = (change: (current: StoredTargets) => Partial<StoredTargets>) => {
    if (sheet === undefined) return
    void changeTargets(db, repositories, (profile) => {
      const { proteinMode, proteinValue, kcalTarget } = profile ?? UNSTORED
      const current = { proteinMode, proteinValue, kcalTarget }
      return { ...current, ...change(current) }
    })
  }
  const weightKg = sheet?.weightKg
  const perKg = shown.proteinMode === 'perKg'
  const dailyG = dailyProteinG(shown, weightKg)
  const close = () => {
    setCalculating(false)
    onClose()
  }
  return (
    <Sheet
      open={open && sheet !== undefined}
      onClose={close}
      title={t('title')}
      closeLabel={t('close')}
    >
      {calculating && sheet !== undefined ? (
        <TargetCalculator
          initial={{
            ...sheet.answers,
            birthYear: sheet.answers.birthYear ?? year - start.ageYears,
          }}
          bodyFat={
            sheet.bodyFat === null
              ? null
              : { pct: sheet.bodyFat.pct, date: formatShortDay(sheet.bodyFat.localDate, locale) }
          }
          maintenance={sheet.maintenance}
          year={year}
          onBack={() => {
            setCalculating(false)
          }}
          onApply={(chosen, estimate) => {
            void applyEstimate(db, repositories, {
              answers: chosen,
              targets: estimate,
              measuredAt: new Date().toISOString(),
              timeZone: deviceTimeZone(),
            }).then(() => {
              setCalculating(false)
            })
          }}
          onSaveDetails={
            sheet.stored === null
              ? null
              : ({ weightKg: chosenKg, ...details }) => {
                  void saveDetails(db, repositories, {
                    details,
                    changedWeightKg: chosenKg === sheet.answers.weightKg ? null : chosenKg,
                    measuredAt: new Date().toISOString(),
                    timeZone: deviceTimeZone(),
                  }).then(() => {
                    setCalculating(false)
                  })
                }
          }
        />
      ) : (
        <div className="flex flex-col gap-16">
          {sheet !== undefined && (
            <Pressable
              onClick={() => {
                setCalculating(true)
              }}
              className="flex items-center justify-between gap-12 rounded-group bg-sunk px-16 py-12 text-left"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-body font-semibold text-ink">{t('calculate')}</span>
                <span className="text-label text-ink-3">
                  {sheet.answers.birthYear === null
                    ? t('calculateHint')
                    : t('recalculateHint', {
                        sex: tCalculator(`sexOption.${sheet.answers.sex}`),
                        birthYear: String(sheet.answers.birthYear),
                        height: String(sheet.answers.heightCm),
                      })}
                </span>
              </span>
              <span className="text-ink-3">
                <Chevron direction="right" />
              </span>
            </Pressable>
          )}
          <p className="text-label text-ink-2">{sheet?.stored == null ? t('notSet') : t('hint')}</p>
          <div className="flex flex-col gap-8">
            <span className="text-label text-ink-3">
              {perKg ? t('proteinPerKg') : t('proteinPerDay')}
            </span>
            {(perKg || weightKg !== undefined) && (
              <SegmentedControl
                label={t('proteinMode')}
                options={proteinModeSchema.options}
                value={shown.proteinMode}
                onChange={(proteinMode) => {
                  if (weightKg === undefined || proteinMode === shown.proteinMode) return
                  save((current) => ({
                    proteinMode,
                    proteinValue: convert(current, proteinMode, weightKg),
                  }))
                }}
                optionLabel={(mode) => t(`proteinModeOption.${mode}`)}
              />
            )}
            {perKg ? (
              <Stepper
                value={shown.proteinValue.toFixed(1)}
                editValue={shown.proteinValue.toFixed(1)}
                inputMode="decimal"
                label={t('proteinPerKgInput')}
                onEnter={(text) => {
                  const proteinValue = parseProteinPerKg(text)
                  if (proteinValue !== null) save(() => ({ proteinValue }))
                }}
                canDecrease={tenth(shown.proteinValue - proteinPerKg.step) >= proteinPerKg.min}
                decreaseLabel={t('proteinDown')}
                increaseLabel={t('proteinUp')}
                onStep={(direction) => {
                  save((current) => {
                    // The button belongs to the mode shown; after a switch it does nothing.
                    if (current.proteinMode !== 'perKg') return {}
                    const next = tenth(current.proteinValue + direction * proteinPerKg.step)
                    return parseProteinPerKg(String(next)) === null ? {} : { proteinValue: next }
                  })
                }}
              />
            ) : (
              <Stepper
                value={String(shown.proteinValue)}
                editValue={String(shown.proteinValue)}
                inputMode="decimal"
                label={t('protein')}
                onEnter={(text) => {
                  const proteinValue = parseProteinTarget(text)
                  if (proteinValue !== null) save(() => ({ proteinValue }))
                }}
                canDecrease={shown.proteinValue > proteinStepG}
                decreaseLabel={t('proteinDown')}
                increaseLabel={t('proteinUp')}
                onStep={(direction) => {
                  save((current) => {
                    if (current.proteinMode !== 'fixed') return {}
                    const next = current.proteinValue + direction * proteinStepG
                    return next > 0 ? { proteinValue: next } : {}
                  })
                }}
              />
            )}
            {perKg && weightKg !== undefined && dailyG !== null && (
              <p className="num text-label text-ink-3">
                {t('perKgResult', { protein: dailyG, weight: weightKg })}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-8">
            <span className="text-label text-ink-3">{t('energyPerDay')}</span>
            <Stepper
              value={String(shown.kcalTarget)}
              editValue={String(shown.kcalTarget)}
              inputMode="numeric"
              label={t('energy')}
              onEnter={(text) => {
                const kcal = parseKcalTarget(text)
                if (kcal !== null) save(() => ({ kcalTarget: kcal }))
              }}
              canDecrease={shown.kcalTarget > kcalStep}
              decreaseLabel={t('energyDown')}
              increaseLabel={t('energyUp')}
              onStep={(direction) => {
                save((current) => {
                  const next = current.kcalTarget + direction * kcalStep
                  return next > 0 ? { kcalTarget: next } : {}
                })
              }}
            />
          </div>
          {offered && (
            <Button
              kind="main"
              onClick={() => {
                save(() => ({}))
                close()
              }}
            >
              {t('accept')}
            </Button>
          )}
        </div>
      )}
    </Sheet>
  )
}
