'use client'

import {
  dailyWeights,
  domainConfig,
  type FactNeeds,
  gainVerdict,
  type GainVerdict,
  type LocalDate,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'

import { liveBodyMetrics } from '@/db/body-metrics'
import { db } from '@/db/client'
import { liveRows } from '@/db/live-rows'
import { useLiveQuery } from '@/db/use-live-query'
import { formatShortDay } from '@/features/history/dates'
import { keepTogether } from '@/i18n/keep-together'
import { Verdict, type VerdictTone } from '@/ui/verdict'

import { useCentimetres } from './use-centimetres'

const readBody = async () => {
  const [measurements, weighIns] = await Promise.all([
    liveRows(db.bodyMeasurements),
    liveBodyMetrics(db),
  ])
  return { measurements, weights: dailyWeights(weighIns) }
}

const toneOf: Record<GainVerdict, VerdictTone> = {
  muscle: 'ok',
  waist: 'attention',
  unclear: 'plain',
  smallGain: 'plain',
  loss: 'plain',
}

// The verdict's rule over the device's rows; null until something has been
// measured, undefined while loading.
function useGainVerdict(today: LocalDate) {
  const body = useLiveQuery(readBody)
  if (body === undefined) return undefined
  return body.measurements.length === 0 ? null : gainVerdict({ today, ...body })
}

/**
 * Whether the weight gained is likely muscle (M9-11, "Is the gain muscle" in
 * docs/design/progress.md), as a card of the weight page: the verdict, the
 * changes it rests on and the reason, or what the rule still needs. After a
 * loss it names the changes without asking the question. Hidden until something has been measured, when the measurements card below explains
 * what measuring is for.
 */
export function GainVerdictCard({ today }: { today: LocalDate }) {
  const t = useTranslations('progress.gain')
  const { tenth } = useCentimetres()
  const fact = useGainVerdict(today)
  if (fact === undefined || fact === null) return null
  return (
    <section className="flex flex-col gap-12 rounded-group bg-surface p-16">
      <GainFigures fact={fact} />
      {fact.status !== 'learning' && (
        <>
          <p className="text-body">
            {keepTogether(
              t(`reason.${fact.value.verdict}`, {
                untrained: tenth.format(fact.value.untrainedWaistCm),
                min: tenth.format(domainConfig.gainVerdict.minGainKg),
              }),
            )}
          </p>
          <p className="text-label font-normal text-ink-2">{t('note')}</p>
        </>
      )}
    </section>
  )
}

/** The verdict and its figures alone, leading the measurements card of the Progress page. */
export function GainSummary({ today }: { today: LocalDate }) {
  const fact = useGainVerdict(today)
  if (fact === undefined || fact === null) return null
  return (
    <div className="flex flex-col gap-12">
      <GainFigures fact={fact} />
    </div>
  )
}

function GainFigures({ fact }: { fact: ReturnType<typeof gainVerdict> }) {
  const t = useTranslations('progress.gain')
  const locale = useLocale()
  const { signed } = useCentimetres()
  if (fact.status === 'learning') {
    return (
      <>
        <h2 className="text-label text-ink-2">{t('heading')}</h2>
        <NeedsLine needs={fact.needs} />
      </>
    )
  }

  const { basis, value } = fact
  const changes = [
    { key: 'weight', change: value.weightKg, unit: 'kg' },
    { key: 'arm', change: value.armCm, unit: 'cm' },
    { key: 'chest', change: value.chestCm, unit: 'cm' },
    { key: 'waist', change: value.waistCm, unit: 'cm' },
  ] as const
  return (
    <>
      <div className="flex justify-between gap-12 text-label text-ink-2">
        <h2>{t(value.verdict === 'loss' ? 'headingLoss' : 'heading')}</h2>
        <span>
          {t('span', {
            from: formatShortDay(basis.from, locale),
            to: formatShortDay(basis.to, locale),
          })}
        </span>
      </div>
      <Verdict tone={toneOf[value.verdict]} word={t(`verdict.${value.verdict}`)} />
      <dl className="flex flex-wrap justify-between gap-8">
        {changes.map(
          ({ key, change, unit }) =>
            change !== null && (
              <div key={key} className="flex flex-col-reverse">
                <dt className="text-label text-ink-2">{t(key)}</dt>
                <dd className="flex items-baseline gap-4 whitespace-nowrap">
                  <span className="num text-body font-semibold">{signed.format(change)}</span>
                  <span className="text-label text-ink-2">{unit}</span>
                </dd>
              </div>
            ),
        )}
      </dl>
    </>
  )
}

function NeedsLine({ needs }: { needs: FactNeeds }) {
  const t = useTranslations('progress.gain')
  const left = needs.need - needs.have
  if (needs.unit === 'measureWeeks') return <p className="text-body">{t('needWeeks', { left })}</p>
  return <p className="text-body">{t(needs.have === 0 ? 'needDays' : 'needAgain')}</p>
}
