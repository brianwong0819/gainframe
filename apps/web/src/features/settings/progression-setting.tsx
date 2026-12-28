'use client'

import { domainConfig } from '@gainframe/shared'
import { useTranslations } from 'next-intl'

import { progressionSettings } from '@/db/client'
import { useLiveQuery } from '@/db/use-live-query'
import { ChoiceGroup } from '@/ui/choice-group'
import { Switch } from '@/ui/switch'
import { Unfold } from '@/ui/unfold'

const loadSetting = () => progressionSettings.get()

const COUNTS = Array.from({ length: domainConfig.progression.topWorkoutsMax }, (_, index) =>
  String(index + 1),
)

// Whether the workout suggests adding weight, and after how many workouts in
// a row with every set at the top of the range (M4-15). Each change is written
// at once and synced.
export function ProgressionSetting() {
  const t = useTranslations('progressionSetting')
  const setting = useLiveQuery(loadSetting)

  // Prerendered without the row: a tap before it loads would write from the
  // default ("React" in docs/conventions.md).
  if (setting === undefined) return null
  return (
    <section className="flex flex-col gap-16 rounded-group bg-surface p-16">
      <Switch
        checked={setting.enabled}
        onChange={(enabled) => {
          void progressionSettings.set({ enabled })
        }}
        label={t('title')}
        hint={t(setting.enabled ? 'hintOn' : 'hintOff')}
      />
      <Unfold open={setting.enabled} className="-mt-16">
        <div className="flex flex-col gap-8 pt-16">
          <ChoiceGroup
            label={t('count')}
            options={COUNTS}
            value={String(setting.topWorkouts)}
            onChange={(count) => {
              void progressionSettings.set({ topWorkouts: Number(count) })
            }}
            optionLabel={(count) => t('times', { count: Number(count) })}
          />
          <p className="text-label text-ink-3">{t('countHint', { count: setting.topWorkouts })}</p>
        </div>
      </Unfold>
    </section>
  )
}
