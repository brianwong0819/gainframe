'use client'

import { FOOD_ESTIMATES_PER_DAY, type LocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { ButtonLink } from '@/ui/button'

import type { EstimateProblem } from './estimate-error'
import { dayHash } from './log-day'

// When the daily estimate count starts again: the next midnight UTC, the
// server's day for `ai_usage`.
function capResetsAt(): Date {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
}

// The problem's title and sentence, its own action (`action`, or the shared
// one for signing in and for the daily cap) and the way to manual entry, for
// the same earlier day (`day`) when there is one.
export function ProblemNotice({
  problem,
  action,
  day,
}: {
  problem: EstimateProblem
  action: ReactNode
  day: LocalDate | null
}) {
  const t = useTranslations('estimate')
  const locale = useLocale()
  const timeFormat = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' })
  const shared =
    problem === 'signIn' ? (
      <ButtonLink kind="main" href="/settings/sign-in">
        {t('signInAction')}
      </ButtonLink>
    ) : problem === 'capped' ? (
      <ButtonLink kind="main" href={`/food/add${dayHash(day)}`}>
        {t('frequent')}
      </ButtonLink>
    ) : null
  return (
    <section className="flex flex-col gap-12" role="alert">
      <h2 className="text-section">{t(`${problem}.title`)}</h2>
      <p className="text-body text-ink-2">
        {problem === 'capped'
          ? t('capped.body', {
              count: FOOD_ESTIMATES_PER_DAY,
              time: timeFormat.format(capResetsAt()),
            })
          : t(`${problem}.body`)}
      </p>
      {shared ?? (problem === 'unavailable' ? null : action)}
      <ButtonLink kind="second" href={`/food/add${dayHash(day)}`}>
        {t('byHand')}
      </ButtonLink>
    </section>
  )
}
