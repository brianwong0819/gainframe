'use client'

import { useTranslations } from 'next-intl'

import { PlanEditor } from '@/features/plans/plan-editor'
import { usePlan } from '@/features/plans/use-plans'
import { BackLink } from '@/ui/back-link'
import { SettleGate } from '@/ui/settle-gate'
import { useIdFromHash } from '@/ui/use-id-from-hash'

// One plan, at /workout/plan#<id> (see useIdFromHash).
export default function PlanPage() {
  const t = useTranslations('plans')
  const state = usePlan(useIdFromHash())
  return (
    <main className="flex flex-col gap-8">
      <BackLink href="/workout/plans" label={t('title')} />
      {state && (
        <div className="flex flex-col gap-20">
          <SettleGate>
            <PlanEditor state={state} />
          </SettleGate>
        </div>
      )}
      {state === null && <p className="text-body text-ink-2">{t('missing')}</p>}
    </main>
  )
}
