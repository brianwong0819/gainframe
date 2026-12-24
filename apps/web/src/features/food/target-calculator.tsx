'use client'

import {
  type ActivityLevel,
  activityLevelSchema,
  domainConfig,
  estimateTargets,
  type MeasuredMaintenance,
  type Phase,
  phaseSchema,
  sexSchema,
  targetFromMaintenance,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'

import type { CalculatorAnswers } from '@/db/profile'
import { ChoiceGroup } from '@/ui/choice-group'
import { Pressable } from '@/ui/pressable'
import { SegmentedControl } from '@/ui/segmented-control'
import { SheetBack } from '@/ui/sheet-back'
import { Stepper } from '@/ui/stepper'

import { parseBirthYear, parseHeightCm, parseWeightKg } from './targets'

const { step } = domainConfig.estimate

type RestingFrom = 'heightAge' | 'leanMass'
const restingFromOptions: readonly RestingFrom[] = ['heightAge', 'leanMass']

type EnergyFrom = 'log' | 'formula'
const energyFromOptions: readonly EnergyFrom[] = ['log', 'formula']

function hero(chunks: ReactNode) {
  return <span className="num text-section text-ink">{chunks}</span>
}

function NumberField({
  label,
  value,
  inputMode,
  parse,
  onChange,
  stepBy,
  decreaseLabel,
  increaseLabel,
}: {
  label: string
  value: number
  inputMode: 'decimal' | 'numeric'
  parse: (text: string) => number | null
  onChange: (value: number) => void
  stepBy: number
  decreaseLabel: string
  increaseLabel: string
}) {
  return (
    <div className="flex flex-col gap-8">
      <span className="text-label text-ink-3">{label}</span>
      <Stepper
        value={String(value)}
        editValue={String(value)}
        inputMode={inputMode}
        label={label}
        onEnter={(text) => {
          const parsed = parse(text)
          if (parsed !== null) onChange(parsed)
        }}
        canDecrease={parse(String(value - stepBy)) !== null}
        decreaseLabel={decreaseLabel}
        increaseLabel={increaseLabel}
        onStep={(direction) => {
          const next = Math.round((value + direction * stepBy) * 10) / 10
          if (parse(String(next)) !== null) onChange(next)
        }}
      />
    </div>
  )
}

// The target calculator (M4-01, moved forward on 2026-11-23): a few answers
// and a phase give protein and energy targets, shown with how they were
// reached. Nothing is saved until "Use these targets", or, once targets
// exist, "Save my details", which leaves them alone (M7-20); the steppers of
// the targets sheet can change the result afterwards. With a body fat reading in
// the weigh-ins, resting energy can come from lean mass (Katch-McArdle)
// instead; height and age stay the default, as home scales read body fat
// loosely. Once the app knows the user's maintenance energy from their own
// log, or the user has given it on "What it knows about you" (M9-04), the
// energy target starts from that figure plus the phase's change, and the
// formula stays one tap away.
export function TargetCalculator({
  initial,
  bodyFat,
  maintenance,
  year,
  onBack,
  onApply,
  onSaveDetails,
}: {
  initial: CalculatorAnswers
  bodyFat: { pct: number; date: string } | null
  maintenance: MeasuredMaintenance | null
  year: number
  onBack: () => void
  onApply: (
    answers: CalculatorAnswers,
    targets: { proteinG: number; proteinGPerKg: number; kcal: number },
  ) => void
  /** Null before there are targets to keep. */
  onSaveDetails: ((answers: CalculatorAnswers) => void) | null
}) {
  const t = useTranslations('calculator')
  const locale = useLocale()
  const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  const signed = new Intl.NumberFormat(locale, { signDisplay: 'always' })
  const [answers, setAnswers] = useState(initial)
  const set = (changes: Partial<CalculatorAnswers>) => {
    setAnswers((current) => ({ ...current, ...changes }))
  }
  const [restingFrom, setRestingFrom] = useState<RestingFrom>('heightAge')
  const leanPct = restingFrom === 'leanMass' && bodyFat !== null ? bodyFat.pct : null
  const estimate = estimateTargets({ ...answers, year, bodyFatPct: leanPct })
  const [energyFrom, setEnergyFrom] = useState<EnergyFrom>('log')
  const measured = energyFrom === 'log' ? maintenance : null
  const kcal =
    measured === null ? estimate.kcal : targetFromMaintenance(measured.kcal, answers.phase)
  const tenth = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  return (
    <div className="flex flex-col gap-20">
      <SheetBack label={t('back')} onBack={onBack} />
      <p className="text-label text-ink-2">{t('intro')}</p>
      <ChoiceGroup
        label={t('sex')}
        options={sexSchema.options}
        value={answers.sex}
        onChange={(sex) => {
          set({ sex })
        }}
        optionLabel={(option) => t(`sexOption.${option}`)}
      />
      <NumberField
        label={t('birthYear')}
        value={answers.birthYear}
        inputMode="numeric"
        parse={parseBirthYear}
        onChange={(birthYear) => {
          set({ birthYear })
        }}
        stepBy={1}
        decreaseLabel={t('birthYearDown')}
        increaseLabel={t('birthYearUp')}
      />
      <NumberField
        label={t('heightCm')}
        value={answers.heightCm}
        inputMode="decimal"
        parse={parseHeightCm}
        onChange={(heightCm) => {
          set({ heightCm })
        }}
        stepBy={step.heightCm}
        decreaseLabel={t('heightDown')}
        increaseLabel={t('heightUp')}
      />
      <NumberField
        label={t('weightKg')}
        value={answers.weightKg}
        inputMode="decimal"
        parse={parseWeightKg}
        onChange={(weightKg) => {
          set({ weightKg })
        }}
        stepBy={step.weightKg}
        decreaseLabel={t('weightDown')}
        increaseLabel={t('weightUp')}
      />
      <div role="group" aria-label={t('activity')} className="flex flex-col gap-8">
        <span className="text-label text-ink-3">{t('activity')}</span>
        <div className="flex flex-col rounded-group bg-surface">
          {activityLevelSchema.options.map((level: ActivityLevel) => (
            <Pressable
              key={level}
              aria-pressed={level === answers.activityLevel}
              onClick={() => {
                set({ activityLevel: level })
              }}
              className="flex items-center justify-between gap-12 px-16 py-12 text-left"
            >
              <span className="flex min-w-0 flex-col">
                <span className="text-body text-ink">{t(`activityOption.${level}.name`)}</span>
                <span className="text-label text-ink-3">{t(`activityOption.${level}.detail`)}</span>
              </span>
              <span
                aria-hidden
                className={`size-20 shrink-0 rounded-full border ${level === answers.activityLevel ? 'border-ink bg-ink' : 'border-line'}`}
              />
            </Pressable>
          ))}
        </div>
      </div>
      <ChoiceGroup
        label={t('phase')}
        options={phaseSchema.options}
        value={answers.phase}
        onChange={(phase: Phase) => {
          set({ phase })
        }}
        optionLabel={(option) => t(`phaseOption.${option}`)}
      />
      <section
        aria-label={t('result')}
        className="flex flex-col gap-8 rounded-group bg-surface p-16"
      >
        <span className="text-label text-ink-3">{t('result')}</span>
        {maintenance !== null && (
          <SegmentedControl
            label={t('energyFrom')}
            options={energyFromOptions}
            value={energyFrom}
            onChange={setEnergyFrom}
            optionLabel={(option) => t(`energyOption.${option}`)}
          />
        )}
        {measured !== null && (
          <p className="text-label text-ink-3">
            {measured.source === 'own'
              ? t('maintenanceOwn', { kcal: whole.format(measured.kcal) })
              : t('maintenanceLog', {
                  kcal: whole.format(measured.kcal),
                  days: measured.foodDays,
                })}
          </p>
        )}
        {measured === null && bodyFat !== null && (
          <>
            <SegmentedControl
              label={t('restingFrom')}
              options={restingFromOptions}
              value={restingFrom}
              onChange={setRestingFrom}
              optionLabel={(option) => t(`restingOption.${option}`)}
            />
            {leanPct !== null && (
              <p className="text-label text-ink-3">
                {t('bodyFatNote', { pct: bodyFat.pct, date: bodyFat.date })}
              </p>
            )}
          </>
        )}
        <p className="flex flex-wrap items-baseline gap-x-16 gap-y-4">
          <span className="text-label text-ink-2">
            {t.rich('proteinResult', { protein: whole.format(estimate.proteinG), num: hero })}
          </span>
          <span className="text-label text-ink-2">
            {t.rich('energyResult', { kcal: whole.format(kcal), num: hero })}
          </span>
        </p>
        {measured === null && leanPct !== null && (
          <p className="num text-label text-ink-3">
            {t('howResting', { lean: tenth.format(answers.weightKg * (1 - leanPct / 100)) })}
          </p>
        )}
        <p className="num text-label text-ink-3">
          {measured !== null
            ? estimate.phaseKcal === 0
              ? t('howEnergyMaintenance', { maintenance: whole.format(measured.kcal) })
              : t('howEnergyMeasured', {
                  maintenance: whole.format(measured.kcal),
                  change: signed.format(estimate.phaseKcal),
                })
            : estimate.phaseKcal === 0
              ? t('howEnergyBalance', {
                  resting: whole.format(estimate.restingKcal),
                  factor: estimate.activityFactor,
                })
              : t('howEnergy', {
                  resting: whole.format(estimate.restingKcal),
                  factor: estimate.activityFactor,
                  change: signed.format(estimate.phaseKcal),
                })}
        </p>
        <p className="num text-label text-ink-3">
          {t('howProtein', {
            weight: answers.weightKg,
            perKg: estimate.proteinGPerKg,
          })}
        </p>
      </section>
      <Pressable
        onClick={() => {
          onApply(answers, {
            proteinG: estimate.proteinG,
            proteinGPerKg: estimate.proteinGPerKg,
            kcal,
          })
        }}
        className="rounded-full bg-accent px-16 py-12 text-body font-semibold text-accent-ink"
      >
        {t('apply')}
      </Pressable>
      {onSaveDetails !== null && (
        <Pressable
          onClick={() => {
            onSaveDetails(answers)
          }}
          className="rounded-full bg-sunk px-16 py-12 text-body font-semibold text-ink"
        >
          {t('saveDetails')}
        </Pressable>
      )}
    </div>
  )
}
