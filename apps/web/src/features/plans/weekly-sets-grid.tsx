import { TRAINED_MUSCLES, type TrainedMuscle } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { useSetsFormat } from '../progress/muscle-section'

// The sets a week a plan or template gives each muscle group it trains, most
// first, with how they are counted.
export function WeeklySetsGrid({ weekly }: { weekly: Record<TrainedMuscle, number> }) {
  const t = useTranslations('templates')
  const tMuscle = useTranslations('muscle')
  const formatSets = useSetsFormat()
  const muscles = TRAINED_MUSCLES.filter((muscle) => weekly[muscle] > 0).toSorted(
    (a, b) => weekly[b] - weekly[a],
  )
  return (
    <>
      <dl className="grid grid-cols-3 gap-8">
        {muscles.map((muscle) => (
          <div key={muscle} className="flex flex-col rounded-ctl bg-sunk px-12 py-8">
            <dt className="text-label text-ink-3">{tMuscle(muscle)}</dt>
            <dd className="num text-body text-ink">{formatSets(weekly[muscle])}</dd>
          </div>
        ))}
      </dl>
      <p className="text-label text-ink-3">{t('weeklySetsHint')}</p>
    </>
  )
}
