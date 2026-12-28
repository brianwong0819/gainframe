'use client'

import {
  type BodyMetric,
  dailyWeights,
  daysBetween,
  domainConfig,
  farFromAverage,
  type LocalDate,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { deleteWeighIn, saveWeighIn } from '@/db/body-metrics'
import { db, repositories } from '@/db/client'
import { formatDay, formatShortDay } from '@/features/history/dates'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Button } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { ConfirmButton } from '@/ui/confirm-button'
import { DayButtons } from '@/ui/day-buttons'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { Stepper } from '@/ui/stepper'

import { parseBodyFat, parseBodyWeight, parseMuscleMass, stepTenth } from './weigh-in'

const { step, scanStart } = domainConfig.bodyWeight

interface Scan {
  bodyFatPct: number
  skeletalMuscleKg: number
}

interface Entry {
  date: LocalDate
  weightKg: number
  scan: Scan | null
}

const scanOf = ({ bodyFatPct, skeletalMuscleKg }: BodyMetric): Scan | null =>
  bodyFatPct === null || skeletalMuscleKg === null ? null : { bodyFatPct, skeletalMuscleKg }

// What is stored for a day: its last weight, with the figures of its last scan.
function recordOf(rows: readonly BodyMetric[], date: LocalDate): Entry | null {
  const day = rows.filter(({ localDate }) => localDate === date)
  const last = day.at(-1)
  if (last === undefined) return null
  const scanned = day.findLast((row) => scanOf(row) !== null)
  return { date, weightKg: last.weightKg, scan: scanned === undefined ? null : scanOf(scanned) }
}

// The last row up to `date`, else the first one after it.
const nearest = (rows: readonly BodyMetric[], date: LocalDate) =>
  rows.findLast(({ localDate }) => localDate <= date) ?? rows[0]

/**
 * The weigh-in sheet ("Progress charts" in docs/design/progress.md) for today
 * or, by its arrows or `startDate`, an earlier day: one stepper holding the
 * day's weight or the one before it, optional scan figures behind a row, and a
 * save button that names the value. A weight far from the average is asked
 * about once before it is saved. Mounted afresh each time it opens; `rows`, the
 * live weigh-ins with the oldest first, are kept as they were then, so nothing
 * changes under a sheet that closes after saving.
 */
export function WeighInSheet({
  open,
  onClose,
  today,
  rows: liveRows,
  startDate = null,
}: {
  open: boolean
  onClose: () => void
  today: LocalDate
  rows: readonly BodyMetric[]
  startDate?: LocalDate | null
}) {
  const t = useTranslations('weighIn')
  const locale = useLocale()
  const tenth = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const [rows] = useState(liveRows)
  // Null for today, which moves on when the sheet stays open past midnight.
  const [picked, setPicked] = useState(startDate)
  const [entered, setEntered] = useState<Entry | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [asked, setAsked] = useState<Entry | null>(null)
  const [saving, setSaving] = useState(false)

  const date = picked ?? today
  const stored = recordOf(rows, date)
  const last = nearest(rows, date)
  // What was entered stays with its day. Entered for a day without a weigh-in,
  // it moves on to the next such day: the weight first, then the right day.
  const kept =
    entered !== null &&
    (entered.date === date || (stored === null && recordOf(rows, entered.date) === null))
      ? entered
      : null
  const { weightKg, scan } = kept ??
    stored ?? { weightKg: last?.weightKg ?? domainConfig.estimate.start.weightKg, scan: null }
  const weight = tenth.format(weightKg)
  const enter = (change: Partial<Omit<Entry, 'date'>>) => {
    setEntered({ date, weightKg, scan, ...change })
  }

  const openScan = () => {
    setScanOpen(true)
    if (scan !== null) return
    const lastScan = nearest(
      rows.filter((row) => scanOf(row) !== null),
      date,
    )
    enter({
      scan: (lastScan === undefined ? null : scanOf(lastScan)) ?? {
        bodyFatPct: scanStart.bodyFatPct,
        skeletalMuscleKg: Math.round(weightKg * scanStart.skeletalMuscleShare * 10) / 10,
      },
    })
  }

  const isAsked = asked?.date === date && asked.weightKg === weightKg
  // A weight already stored for the day was confirmed when it was logged.
  const farFrom = () =>
    stored?.weightKg === weightKg
      ? null
      : farFromAverage(dailyWeights(rows), { localDate: date, weightKg })
  const far = isAsked ? farFrom() : null
  const save = () => {
    if (!isAsked && farFrom() !== null) {
      setAsked({ date, weightKg, scan })
      return
    }
    setSaving(true)
    void saveWeighIn(db, repositories, {
      localDate: date,
      weightKg,
      bodyFatPct: scan?.bodyFatPct ?? null,
      skeletalMuscleKg: scan?.skeletalMuscleKg ?? null,
      now: new Date().toISOString(),
      timeZone: deviceTimeZone(),
    }).then(onClose)
  }

  let hint = t('typeHint')
  if (stored !== null) {
    hint = t(date === today ? 'todayHint' : 'dayHint', { weight: tenth.format(stored.weightKg) })
  } else if (last !== undefined && last.localDate < date) {
    hint = t('lastHint', {
      weight: tenth.format(last.weightKg),
      date: formatDay(last.localDate, locale),
    })
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('title')} closeLabel={t('close')}>
      <div className="flex flex-col gap-16">
        <div className="flex flex-col gap-8">
          <div className="flex items-center justify-between gap-12">
            <span className="text-label text-ink-2" aria-live="polite">
              {date === today
                ? t('when', { date: formatDay(date, locale) })
                : t('daysAgo', { days: daysBetween(date, today), date: formatDay(date, locale) })}
            </span>
            <DayButtons
              date={date}
              today={today}
              onChange={(next) => {
                setPicked(next === today ? null : next)
                setScanOpen(false)
              }}
              ground="bg-sunk"
            />
          </div>
          <Stepper
            value={weight}
            editValue={String(weightKg)}
            inputMode="decimal"
            label={t('weight')}
            unit="kg"
            onEnter={(text) => {
              const typed = parseBodyWeight(text)
              if (typed !== null) enter({ weightKg: Math.round(typed * 10) / 10 })
            }}
            canDecrease={parseBodyWeight(String(stepTenth(weightKg, step.weightKg, -1))) !== null}
            decreaseLabel={t('weightDown')}
            increaseLabel={t('weightUp')}
            onStep={(direction) => {
              const next = stepTenth(weightKg, step.weightKg, direction)
              if (parseBodyWeight(String(next)) !== null) enter({ weightKg: next })
            }}
          />
          {/* Room for two lines, so that the arrows stay put from day to day. */}
          <p className="min-h-40 text-label text-ink-2">{hint}</p>
        </div>
        {scan === null || !scanOpen ? (
          <Pressable
            onClick={openScan}
            className="flex items-center justify-between gap-12 rounded-group bg-sunk px-16 py-12 text-left"
          >
            <span className="text-body text-ink">
              {scan === null
                ? t('addScan')
                : t('scanValues', {
                    fat: tenth.format(scan.bodyFatPct),
                    muscle: tenth.format(scan.skeletalMuscleKg),
                  })}
            </span>
            <span className="flex items-center gap-8 text-label text-ink-3">
              {scan === null && t('optional')}
              <Chevron direction="right" />
            </span>
          </Pressable>
        ) : (
          <div className="flex flex-col gap-12 border-t border-line pt-16">
            <div className="flex items-center justify-between gap-12">
              <span className="text-label text-ink-3">{t('scanHeading')}</span>
              <Pressable
                onClick={() => {
                  enter({ scan: null })
                }}
                className="tap-area text-label text-ink-2"
              >
                {t('removeScan')}
              </Pressable>
            </div>
            <ScanStepper
              label={t('bodyFat')}
              unit="%"
              value={scan.bodyFatPct}
              stepBy={step.bodyFatPct}
              parse={parseBodyFat}
              downLabel={t('bodyFatDown')}
              upLabel={t('bodyFatUp')}
              onChange={(bodyFatPct) => {
                enter({ scan: { ...scan, bodyFatPct } })
              }}
            />
            <ScanStepper
              label={t('muscle')}
              unit="kg"
              value={scan.skeletalMuscleKg}
              stepBy={step.skeletalMuscleKg}
              parse={parseMuscleMass}
              downLabel={t('muscleDown')}
              upLabel={t('muscleUp')}
              onChange={(skeletalMuscleKg) => {
                enter({ scan: { ...scan, skeletalMuscleKg } })
              }}
            />
            <p className="text-label text-ink-3">{t('scanNote')}</p>
          </div>
        )}
        {/* The delete button takes the tip's place and its room, for the same reason. */}
        <div className="grid min-h-tap items-center">
          <p
            className={`col-start-1 row-start-1 text-label text-ink-3 ${stored === null ? '' : 'invisible'}`}
          >
            {t('tip')}
          </p>
          {stored !== null && (
            <div className="col-start-1 row-start-1 flex">
              <ConfirmButton
                key={date}
                label={t('delete')}
                confirmLabel={t('confirmDelete')}
                onConfirm={() => {
                  onClose()
                  void deleteWeighIn(db, repositories, date)
                }}
              />
            </div>
          )}
        </div>
        <div className="sheet-footer flex flex-col gap-8">
          {far !== null && (
            <p role="status" className="animate-reveal text-center text-body text-balance text-ink">
              {t('far', {
                date: formatShortDay(far.localDate, locale),
                kind: far.isAverage ? 'average' : 'reading',
                average: tenth.format(far.averageKg),
                way: weightKg < far.averageKg ? 'less' : 'more',
                difference: tenth.format(Math.abs(weightKg - Math.round(far.averageKg * 10) / 10)),
                weight,
              })}
            </p>
          )}
          <Button kind="main" busy={saving} onClick={save}>
            {t(far === null ? 'save' : 'saveFar', { weight })}
          </Button>
        </div>
      </div>
    </Sheet>
  )
}

function ScanStepper({
  label,
  unit,
  value,
  stepBy,
  parse,
  downLabel,
  upLabel,
  onChange,
}: {
  label: string
  unit: string
  value: number
  stepBy: number
  parse: (text: string) => number | null
  downLabel: string
  upLabel: string
  onChange: (value: number) => void
}) {
  const locale = useLocale()
  const tenth = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
  const next = (direction: -1 | 1) => parse(String(stepTenth(value, stepBy, direction)))
  return (
    <div className="flex flex-col gap-8">
      <span className="text-label text-ink-3">{label}</span>
      <Stepper
        value={tenth.format(value)}
        editValue={String(value)}
        inputMode="decimal"
        label={label}
        unit={unit}
        onEnter={(text) => {
          const typed = parse(text)
          if (typed !== null) onChange(Math.round(typed * 10) / 10)
        }}
        canDecrease={next(-1) !== null}
        decreaseLabel={downLabel}
        increaseLabel={upLabel}
        onStep={(direction) => {
          const stepped = next(direction)
          if (stepped !== null) onChange(stepped)
        }}
      />
    </div>
  )
}
