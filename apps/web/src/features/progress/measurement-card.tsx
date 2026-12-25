'use client'

import {
  type BodySite,
  type LocalDate,
  measurementHistory,
  type SiteHistory,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { type ReactNode, useState } from 'react'

import { db } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { formatShortDay } from '@/features/history/dates'
import { Button } from '@/ui/button'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { Sparkline } from '@/ui/sparkline'

import { MeasureSheet } from './measure-sheet'
import { MeasurementSheet } from './measurement-sheet'
import { at } from './strength-chart'
import { useCentimetres } from './use-centimetres'

const readMeasurements = () => db.bodyMeasurements.toArray()

/**
 * Body circumferences on the Progress page and the weight page ("Body
 * measurements" in docs/design/progress.md): a row per measured site with its
 * trend line, the latest value and the change against the measurement before; a row opens the
 * site's chart, and the button opens the sheet that logs new ones. On the
 * Progress page `summary` leads the card once something has been measured, and
 * the rows stay folded until they are asked for or something is logged.
 */
export function MeasurementCard({ today, summary }: { today: LocalDate; summary?: ReactNode }) {
  const t = useTranslations('measurements')
  const [measuring, setMeasuring] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [site, setSite] = useState<{ name: BodySite; open: boolean } | null>(null)
  const rows = useLiveQuery(readMeasurements)
  if (rows === undefined) return null

  const history = measurementHistory(rows)
  const opened = history.find((entry) => entry.site === site?.name)
  const summarised = summary !== undefined && history.length > 0
  const folded = summarised && !expanded

  return (
    <section className="flex flex-col rounded-group bg-surface p-16">
      {summarised && summary}
      {!folded && (
        <div
          className={`flex justify-between gap-12 pb-8 text-label text-ink-2 ${summarised ? 'mt-12 border-t border-line pt-12' : ''}`}
        >
          <h2>{t('heading')}</h2>
          {history.length > 0 && <span>{t('versusLastHeading')}</span>}
        </div>
      )}
      {history.length === 0 && <p className="pb-16 text-body text-ink-2">{t('empty')}</p>}
      {history.length > 0 && !folded && (
        <ul className={`pb-12 ${summarised ? 'animate-reveal' : ''}`}>
          {history.map((entry) => (
            <SiteRow
              key={entry.site}
              history={entry}
              onOpen={() => {
                setSite({ name: entry.site, open: true })
              }}
            />
          ))}
        </ul>
      )}
      <div
        className={
          folded
            ? 'mt-12 flex items-center justify-between gap-12 border-t border-line pt-12'
            : 'flex flex-col'
        }
      >
        {folded && (
          <h2 className="min-w-0 flex-1">
            <Pressable
              onClick={() => {
                setExpanded(true)
              }}
              className="flex w-full items-center gap-4 py-12 text-left text-body font-medium text-ink-2"
            >
              {t('showSites', { count: history.length })}
              <Chevron direction="right" />
            </Pressable>
          </h2>
        )}
        <Button
          kind="second"
          onClick={() => {
            // What is logged now shows in its row, so the rows open with it.
            setExpanded(true)
            setMeasuring(true)
          }}
          className="shrink-0"
        >
          {t('log')}
        </Button>
      </div>
      <MeasureSheet
        open={measuring}
        onClose={() => {
          setMeasuring(false)
        }}
        history={history}
        today={today}
      />
      {opened !== undefined && (
        <MeasurementSheet
          key={opened.site}
          open={site?.open ?? false}
          onClose={() => {
            setSite({ name: opened.site, open: false })
          }}
          history={opened}
          today={today}
        />
      )}
    </section>
  )
}

function SiteRow({ history, onOpen }: { history: SiteHistory; onOpen: () => void }) {
  const t = useTranslations('measurements')
  const locale = useLocale()
  const { tenth, signed } = useCentimetres()
  const { site, points, latest } = history
  return (
    <li className="border-t border-line">
      <Pressable
        onClick={onOpen}
        className="flex w-full items-center justify-between gap-12 py-12 text-left"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body font-semibold">{t(`site.${site}`)}</span>
          <span className="text-label text-ink-2">{formatShortDay(latest.localDate, locale)}</span>
        </span>
        {points.length > 1 && (
          <Sparkline
            points={points.map(({ localDate, valueCm }) => ({ x: at(localDate), y: valueCm }))}
            dotClassName="fill-ink"
          />
        )}
        <span className="flex shrink-0 flex-col items-end">
          <span className="num text-body font-semibold">
            {tenth.format(latest.valueCm)}{' '}
            <span className="text-label font-normal text-ink-2">cm</span>
          </span>
          <span className="num text-label text-ink-2">
            {latest.changeCm === null ? t('firstTime') : signed.format(latest.changeCm)}
          </span>
        </span>
      </Pressable>
    </li>
  )
}
