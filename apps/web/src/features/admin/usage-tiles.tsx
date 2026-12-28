'use client'

import { adminConfig, type AdminOverview } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'

import { formatCost, formatMb, percentOf } from './figures'
import { SpaceBar } from './space-bar'

function Tile({
  name,
  figure,
  unit,
  line,
  children,
}: {
  name: string
  figure: string
  unit: string
  line: string
  children?: ReactNode
}) {
  return (
    <section
      aria-label={name}
      className="flex min-w-0 flex-1 flex-col gap-8 rounded-group bg-surface p-16"
    >
      <h2 className="text-label text-ink-2">{name}</h2>
      <p className="flex items-baseline gap-4 whitespace-nowrap">
        <span className="num text-title">{figure}</span>
        <span className="text-label text-ink-2">{unit}</span>
      </p>
      {children}
      <p className="text-label text-ink-2">{line}</p>
    </section>
  )
}

/** The two things that can run out: the free database and the money for AI. */
export function UsageTiles({ databaseBytes, ai }: Pick<AdminOverview, 'databaseBytes' | 'ai'>) {
  const t = useTranslations('admin.usage')
  const locale = useLocale()
  const { databaseMaxBytes, nearLimitShare } = adminConfig
  const percent = percentOf(databaseBytes, databaseMaxBytes)
  return (
    <div className="flex gap-8">
      <Tile
        name={t('database')}
        figure={formatMb(databaseBytes, locale)}
        unit="MB"
        line={t('databaseLine', { percent: Math.round(percent) })}
      >
        <SpaceBar percent={percent} short={percent >= nearLimitShare * 100} />
      </Tile>
      <Tile
        name={t('ai')}
        figure={formatCost(ai.costMicroUsd, locale)}
        unit={t('dollars')}
        line={t('aiLine', { calls: ai.calls })}
      />
    </div>
  )
}
