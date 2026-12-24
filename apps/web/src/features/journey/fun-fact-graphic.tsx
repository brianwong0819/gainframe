'use client'

import type { FunBar, FunFact, FunGraphic, FunLabel, FunTone } from '@gainframe/shared'
import { motion, useReducedMotion } from 'motion/react'
import { useLocale, useMessages, useTranslations } from 'next-intl'
import { Fragment } from 'react'

import { formatHourTick } from '@/features/history/dates'
import { pop, ROLL_STAGGER_S, std } from '@/ui/motion'

import { type FactId, factKeys } from './fact-keys'
import type { FilledValues } from './fun-fact-card'

const TONE: Record<FunTone, string> = {
  accent: 'bg-accent',
  soft: 'bg-accent-soft',
  muted: 'bg-ink-3',
}

// Cells, plates and dots pop in one after another, the whole run within
// this many stagger steps however many there are.
const STAGGER_STEPS = 14

const delay = (index: number, count: number) =>
  Math.round((index * STAGGER_STEPS) / Math.max(count, 1)) * ROLL_STAGGER_S

/**
 * A fun fact's one graphic ("Since day one" in docs/design/journey.md): a unit
 * grid with a legend saying what one cell is, paired bars, a barbell with its
 * plates, or a 24-hour strip, in ink and accent only.
 */
export function FunFactGraphic(props: {
  fact: FunFact
  id: FactId
  values: FilledValues
  label: (label: FunLabel) => string
  barValue: (bar: FunBar) => string
}) {
  const { graphic } = props.fact
  return (
    <div aria-hidden className="flex flex-col gap-8 pt-8">
      {graphic.kind === 'units' && <Units graphic={graphic} {...props} />}
      {graphic.kind === 'bars' && <Bars rows={graphic.rows} {...props} />}
      {graphic.kind === 'plates' && <Plates rows={graphic.rows} />}
      {graphic.kind === 'day' && <DayStrip hours={graphic.hours} />}
    </div>
  )
}

const SHAPE = {
  square: 'aspect-square rounded-[calc(var(--radius-ctl)/3)]',
  dot: 'aspect-square rounded-full',
  wide: 'aspect-[8/5] rounded-[calc(var(--radius-ctl)/3)]',
  tall: 'aspect-[1/2] rounded-[calc(var(--radius-ctl)/3)]',
} as const

function Units({
  graphic,
  id,
  values,
}: {
  graphic: Extract<FunGraphic, { kind: 'units' }>
  id: FactId
  values: FilledValues
}) {
  const t = useTranslations('journey.funFacts')
  const keys = factKeys(useMessages().journey.funFacts)
  const reduce = useReducedMotion() === true
  const { cells, shape } = graphic
  const columns = shape === 'wide' ? 10 : shape === 'tall' ? 16 : cells.length <= 10 ? 10 : 20
  const tones = new Set(cells)
  return (
    <>
      <div
        className="grid gap-4"
        style={{ gridTemplateColumns: `repeat(${String(columns)}, minmax(0, 1fr))` }}
      >
        {cells.map((tone, index) => (
          <motion.span
            key={index}
            className={`block ${SHAPE[shape]} ${TONE[tone]}`}
            initial={reduce ? false : { opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ ...pop, delay: delay(index, cells.length) }}
          />
        ))}
      </div>
      {keys.isUnitFact(id) && (
        <Legend
          items={[
            ...(tones.has('accent')
              ? [{ tone: 'accent' as const, text: t(`fact.${id}.unit`, values) }]
              : []),
            ...(tones.has('soft')
              ? [{ tone: 'soft' as const, text: t(`fact.${id}.soft`, values) }]
              : []),
          ]}
        />
      )}
    </>
  )
}

function Bars({
  rows,
  label,
  barValue,
}: {
  rows: readonly FunBar[]
  label: (label: FunLabel) => string
  barValue: (bar: FunBar) => string
}) {
  const reduce = useReducedMotion() === true
  const max = Math.max(...rows.map(({ value }) => value), Number.MIN_VALUE)
  return (
    <div className="grid grid-cols-[max-content_minmax(0,1fr)_max-content] items-center gap-8">
      {rows.map((bar, index) => (
        <Fragment key={`${bar.label.key}-${String(index)}`}>
          <span className="text-label text-ink-2">{label(bar.label)}</span>
          <span className="block h-12 overflow-hidden rounded-full bg-sunk">
            <motion.span
              className={`block h-12 origin-left rounded-full ${TONE[bar.tone]}`}
              initial={reduce ? false : { scaleX: 0 }}
              animate={{ scaleX: Math.max(0, bar.value) / max }}
              transition={{ ...std, delay: delay(index, rows.length) }}
            />
          </span>
          <span className="num text-right text-label whitespace-nowrap text-ink">
            {barValue(bar)}
          </span>
        </Fragment>
      ))}
    </div>
  )
}

const PLATE_HEIGHT: Record<number, number> = { 20: 44, 15: 40, 10: 34, 5: 26, 2.5: 20, 1.25: 16 }
const PLATE_W = 7
const PLATE_GAP = 2
const COLLAR = 24
const PLATES_H = 48

function Plates({ rows }: { rows: Extract<FunGraphic, { kind: 'plates' }>['rows'] }) {
  const t = useTranslations('journey.funFacts.plates')
  const reduce = useReducedMotion() === true
  const most = Math.max(1, ...rows.map(({ plates }) => plates.length))
  const half = COLLAR + most * (PLATE_W + PLATE_GAP) + 8
  const width = half * 2
  return (
    <>
      {rows.map(({ label, kg, plates }, row) => (
        <div
          key={label}
          className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-8"
        >
          <span className="text-label text-ink-2">{t(label)}</span>
          <svg
            viewBox={`0 0 ${String(width)} ${String(PLATES_H)}`}
            width={width}
            height={PLATES_H}
            className="block max-w-full"
          >
            <rect
              x={0}
              y={PLATES_H / 2 - 2}
              width={width}
              height={4}
              rx={2}
              className="fill-ink-3"
            />
            {plates.flatMap((plate, index) => {
              const h = PLATE_HEIGHT[plate] ?? PLATES_H / 2
              const offset = COLLAR + index * (PLATE_W + PLATE_GAP)
              const fill = row === 0 ? 'fill-ink' : 'fill-accent'
              return [half + offset, half - offset - PLATE_W].map((x, side) => (
                <motion.rect
                  key={`${String(index)}-${String(side)}`}
                  x={x}
                  y={(PLATES_H - h) / 2}
                  width={PLATE_W}
                  height={h}
                  rx={2}
                  className={fill}
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                  initial={reduce ? false : { opacity: 0, scale: 0.4 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ ...pop, delay: delay(row * most + index, rows.length * most) }}
                />
              ))
            })}
          </svg>
          <span className="num text-right text-label text-ink">{kg} kg</span>
        </div>
      ))}
      <Legend
        items={[
          { tone: 'ink', text: t('legendFirst') },
          { tone: 'accent', text: t('legendNow') },
        ]}
      />
    </>
  )
}

const DAY_W = 288
const DAY_H = 24
const TICKS = [0, 6, 12, 18, 24]

function DayStrip({ hours }: { hours: readonly number[] }) {
  const t = useTranslations('journey.funFacts.day')
  const locale = useLocale()
  const reduce = useReducedMotion() === true
  return (
    <>
      <svg viewBox={`0 0 ${String(DAY_W)} ${String(DAY_H)}`} className="block w-full">
        <rect x={0} y={DAY_H / 2 - 2} width={DAY_W} height={4} rx={2} className="fill-sunk" />
        {hours.map((hour, index) => (
          <motion.circle
            key={index}
            cx={4 + (hour / 24) * (DAY_W - 8)}
            cy={DAY_H / 2}
            r={4}
            className="fill-accent-soft"
            style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
            initial={reduce ? false : { opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ ...pop, delay: delay(index, hours.length) }}
          />
        ))}
      </svg>
      <div className="num flex justify-between text-caption text-ink-3">
        {TICKS.map((tick) => (
          <span key={tick}>{formatHourTick(tick, locale)}</span>
        ))}
      </div>
      <Legend items={[{ tone: 'soft', text: t('legend') }]} />
    </>
  )
}

function Legend({ items }: { items: readonly { tone: FunTone | 'ink'; text: string }[] }) {
  return (
    <p className="flex flex-wrap gap-x-12 gap-y-4 text-label text-ink-2">
      {items.map(({ tone, text }) => (
        <span key={text} className="inline-flex items-center gap-8">
          <span
            className={`size-8 shrink-0 rounded-[calc(var(--radius-ctl)/6)] ${
              tone === 'ink' ? 'bg-ink' : TONE[tone]
            }`}
          />
          {text}
        </span>
      ))}
    </p>
  )
}
