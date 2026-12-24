'use client'

import { useTranslations } from 'next-intl'

import { planStore } from '@/db/client'
import { Chevron } from '@/ui/chevron'
import { Pressable, PressableLink } from '@/ui/pressable'
import { useOpenPage } from '@/ui/use-open-page'

import { usePlans } from './use-plans'

// The user's plans, the active one marked. A plan starts from a template
// (the main action until the user has a plan) or empty, which opens it in the
// editor; the first plan becomes the active one. The create button appears
// with the list: the prerendered page would show it before hydration, and a
// tap then does nothing.
export function PlanList() {
  const t = useTranslations('plans')
  const openPage = useOpenPage()
  const plans = usePlans()

  return (
    <>
      {plans?.length === 0 && <p className="text-body text-ink-2">{t('none')}</p>}
      {plans?.map(({ plan, active, days }) => (
        <PressableLink
          key={plan.id}
          href={`/workout/plan#${plan.id}`}
          className="flex items-center justify-between gap-12 rounded-group bg-surface p-16"
        >
          <span className="flex min-w-0 flex-col">
            <span className="flex items-center gap-8">
              <span className="truncate text-body font-semibold text-ink">{plan.name}</span>
              {active && (
                <span className="rounded-full bg-accent px-8 text-label text-accent-ink">
                  {t('active')}
                </span>
              )}
            </span>
            <span className="truncate text-label text-ink-3">
              {t('rotation', { count: days.length })}
              {days.length > 0 && ` · ${days.map((day) => day.name).join(' / ')}`}
            </span>
          </span>
          <span className="text-ink-3">
            <Chevron direction="right" />
          </span>
        </PressableLink>
      ))}
      {plans && (
        <div className="flex flex-col gap-8">
          <PressableLink
            href="/workout/templates"
            className={`rounded-ctl py-12 text-center text-body font-semibold ${
              plans.length === 0 ? 'bg-accent text-accent-ink' : 'bg-sunk text-ink'
            }`}
          >
            {t('fromTemplate')}
          </PressableLink>
          <Pressable
            opensPage
            onClick={() => {
              void planStore.create(t('newName'), t('dayName', { n: 1 })).then((plan) => {
                openPage(`/workout/plan#${plan.id}`)
              })
            }}
            className={`rounded-ctl py-12 text-body font-semibold ${
              plans.length === 0 ? 'bg-sunk text-ink' : 'bg-accent text-accent-ink'
            }`}
          >
            {t('create')}
          </Pressable>
        </div>
      )}
    </>
  )
}
