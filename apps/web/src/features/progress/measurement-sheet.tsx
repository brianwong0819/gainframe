'use client'

import {
  addDays,
  daysBetween,
  type LocalDate,
  type MeasurementPoint,
  type SiteHistory,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { deleteMeasurement } from '@/db/body-measurements'
import { db, repositories } from '@/db/client'
import { formatDay, formatShortDay } from '@/features/history/dates'
import { ConfirmButton } from '@/ui/confirm-button'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

import { MeasurementChart } from './measurement-chart'
import { useCentimetres } from './use-centimetres'

/**
 * One body site over time: the latest value with its change, the chart, and
 * every measurement, newest first. A tap on a measurement offers to delete it,
 * for a slip of the tape noticed on a later day.
 */
export function MeasurementSheet({
  open,
  onClose,
  history,
  today,
}: {
  open: boolean
  onClose: () => void
  history: SiteHistory
  today: LocalDate
}) {
  const t = useTranslations('measurements')
  return (
    <Sheet open={open} onClose={onClose} title={t(`site.${history.site}`)} closeLabel={t('close')}>
      <SiteTrend history={history} today={today} onEmptied={onClose} />
    </Sheet>
  )
}

function SiteTrend({
  history: { site, points, latest },
  today,
  onEmptied,
}: {
  history: SiteHistory
  today: LocalDate
  onEmptied: () => void
}) {
  const t = useTranslations('measurements')
  const locale = useLocale()
  const { tenth, signed } = useCentimetres()
  const [reading, setReading] = useState<number | null>(null)
  const [picked, setPicked] = useState<LocalDate | null>(null)
  const [yFormat] = useState(() => (value: number) => tenth.format(value))

  const read = reading === null ? undefined : points[reading]
  const shown = read ?? latest
  const first = points[0] ?? latest
  const changeText = ({ changeCm }: MeasurementPoint) =>
    changeCm === null
      ? t('firstTime')
      : changeCm === 0
        ? t('same')
        : t('versusLast', { change: signed.format(changeCm) })

  return (
    <div className="flex flex-col gap-16">
      <div className="flex flex-col gap-4">
        <p className="text-label text-ink-2">{formatDay(shown.localDate, locale)}</p>
        <p className="flex items-baseline gap-4">
          <span className="num text-title">{tenth.format(shown.valueCm)}</span>
          <span className="text-label text-ink-2">cm</span>
        </p>
        <p className="num text-label text-ink-2">
          {changeText(shown)}
          {points.length > 2 && read === undefined && (
            <>
              {' · '}
              {t('sinceFirst', {
                date: formatShortDay(first.localDate, locale),
                change: signed.format(latest.valueCm - first.valueCm),
              })}
            </>
          )}
        </p>
      </div>
      {points.length > 1 ? (
        <MeasurementChart
          points={points}
          label={t('chartLabel', { count: points.length })}
          from={first.localDate}
          to={today}
          xLabels={[
            formatShortDay(first.localDate, locale),
            formatShortDay(
              addDays(first.localDate, Math.round(daysBetween(first.localDate, today) / 2)),
              locale,
            ),
            t('today'),
          ]}
          yFormat={yFormat}
          reading={reading}
          onRead={setReading}
        />
      ) : (
        <p className="text-body text-ink-2">{t('needMore')}</p>
      )}
      <ul>
        {points.toReversed().map((point) => (
          <li key={point.localDate} className="border-t border-line">
            <Pressable
              aria-expanded={picked === point.localDate}
              onClick={() => {
                setPicked(picked === point.localDate ? null : point.localDate)
              }}
              className="flex w-full items-baseline gap-12 py-12 text-left"
            >
              <span className="flex-1 text-body">{formatDay(point.localDate, locale)}</span>
              <span className="num text-label text-ink-2">
                {point.changeCm === null ? '–' : signed.format(point.changeCm)}
              </span>
              <span className="num text-body font-semibold">
                {tenth.format(point.valueCm)}{' '}
                <span className="text-label font-normal text-ink-2">cm</span>
              </span>
            </Pressable>
            {picked === point.localDate && (
              <div className="animate-reveal pb-12">
                <ConfirmButton
                  label={t('delete')}
                  confirmLabel={t('confirmDelete')}
                  onConfirm={() => {
                    if (points.length === 1) onEmptied()
                    void deleteMeasurement(db, repositories, { site, localDate: point.localDate })
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
