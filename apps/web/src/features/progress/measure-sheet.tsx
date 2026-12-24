'use client'

import {
  type BodySite,
  bodySiteSchema,
  type LocalDate,
  type SiteHistory,
  usualSites,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { saveMeasurements } from '@/db/body-measurements'
import { db, repositories } from '@/db/client'
import { formatShortDay } from '@/features/history/dates'
import { deviceTimeZone } from '@/i18n/time-zone'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'
import { Stepper } from '@/ui/stepper'

import { parseCircumference, stepCircumference } from './measurement'
import { useCentimetres } from './use-centimetres'

/**
 * The sheet that logs body circumferences ("Body measurements" in
 * docs/design/progress.md): the sites measured last time, each with a stepper
 * that is empty until touched, and the other sites behind one row. Only the
 * touched sites are saved. Stays mounted, so figures entered before the sheet
 * was closed by accident are still there when it opens again.
 */
export function MeasureSheet({
  open,
  onClose,
  history,
  today,
}: {
  open: boolean
  onClose: () => void
  history: readonly SiteHistory[]
  today: LocalDate
}) {
  const t = useTranslations('measurements')
  const [values, setValues] = useState<ReadonlyMap<BodySite, number>>(new Map())
  const [showAll, setShowAll] = useState(false)
  const [asked, setAsked] = useState(false)
  const [saving, setSaving] = useState(false)

  const usual = usualSites(history)
  const sites = bodySiteSchema.options.filter(
    (site) => showAll || usual.includes(site) || values.has(site),
  )
  const count = values.size

  const save = () => {
    if (count === 0) {
      setAsked(true)
      return
    }
    setSaving(true)
    void saveMeasurements(db, repositories, {
      valuesCm: Object.fromEntries(values),
      measuredAt: new Date().toISOString(),
      timeZone: deviceTimeZone(),
    })
      .then(() => {
        setValues(new Map())
        setShowAll(false)
        onClose()
      })
      .finally(() => {
        setSaving(false)
      })
  }

  return (
    <Sheet open={open} onClose={onClose} title={t('title')} closeLabel={t('close')}>
      <div className="flex flex-col gap-16">
        <p className="text-label text-ink-2">{t('howTo')}</p>
        <ul>
          {sites.map((site) => (
            <SiteField
              key={site}
              site={site}
              history={history.find((entry) => entry.site === site)}
              today={today}
              value={values.get(site)}
              onChange={(value) => {
                setAsked(false)
                setValues((current) => {
                  const next = new Map(current)
                  if (value === undefined) next.delete(site)
                  else next.set(site, value)
                  return next
                })
              }}
            />
          ))}
        </ul>
        {sites.length < bodySiteSchema.options.length && (
          <Pressable
            onClick={() => {
              setShowAll(true)
            }}
            className="flex items-center justify-between gap-12 rounded-group bg-sunk px-16 py-12 text-left text-body text-ink"
          >
            {t('moreSites')}
            <Chevron direction="right" />
          </Pressable>
        )}
        <p className="text-label text-ink-3">{t('tip')}</p>
        <div className="sheet-footer flex flex-col gap-8">
          {asked && (
            <p role="status" className="text-center text-label text-ink-2">
              {t('nothingYet')}
            </p>
          )}
          <Pressable
            disabled={saving}
            onClick={save}
            className="rounded-full bg-accent px-16 py-12 text-body font-semibold text-accent-ink"
          >
            {count === 0 ? t('saveNone') : t('save', { count })}
          </Pressable>
        </div>
      </div>
    </Sheet>
  )
}

function SiteField({
  site,
  history,
  today,
  value,
  onChange,
}: {
  site: BodySite
  history: SiteHistory | undefined
  today: LocalDate
  value: number | undefined
  onChange: (value: number | undefined) => void
}) {
  const t = useTranslations('measurements')
  const locale = useLocale()
  const { tenth, signed } = useCentimetres()
  const name = t(`site.${site}`)
  const last = history?.latest

  let hint = t('firstTime')
  if (last?.localDate === today) hint = t('alreadyToday', { value: tenth.format(last.valueCm) })
  else if (last !== undefined && value === undefined) {
    hint = t('last', {
      value: tenth.format(last.valueCm),
      date: formatShortDay(last.localDate, locale),
    })
  } else if (last !== undefined && value !== undefined) {
    hint =
      value === last.valueCm
        ? t('same')
        : t('versusLast', { change: signed.format(value - last.valueCm) })
  }

  return (
    <li className="flex items-center gap-12 border-t border-line py-8 first:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-body font-semibold">{name}</span>
        <span className="num text-label text-ink-2">{hint}</span>
      </span>
      <span className="w-1/2 shrink-0">
        <Stepper
          value={value === undefined ? '' : tenth.format(value)}
          editValue={value === undefined ? '' : String(value)}
          inputMode="decimal"
          label={t('fieldLabel', { site: name })}
          onEnter={(text) => {
            if (text.trim() === '') onChange(undefined)
            else {
              const typed = parseCircumference(text)
              if (typed !== null) onChange(typed)
            }
          }}
          canDecrease
          decreaseLabel={t('down', { site: name })}
          increaseLabel={t('up', { site: name })}
          onStep={(direction) => {
            onChange(stepCircumference(site, value, last?.valueCm, direction))
          }}
        />
      </span>
    </li>
  )
}
