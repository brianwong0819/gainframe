'use client'

import { type PlanTemplate, planTemplateWeeklySets, TRAINED_MUSCLES } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { planStore } from '@/db/client'
import type { Locale } from '@/i18n/locale'
import { Pressable } from '@/ui/pressable'

import { exerciseName, findLibraryEntry } from '../exercises/library'
import { estimateTemplateS } from './estimate'
import { formatRepRange } from './item-edit'

// The facts line a template's card and detail share: level, days a week,
// estimated session length and goal.
export function useTemplateFacts(): (template: PlanTemplate) => string {
  const t = useTranslations('templates')
  return (template) => {
    const { min, max } = estimateTemplateS(template)
    const minutes =
      min === max
        ? t('duration', { minutes: min / 60 })
        : t('durationRange', { min: min / 60, max: max / 60 })
    return [
      t(`level.${template.level}`),
      t('perWeek', { count: template.daysPerWeek }),
      minutes,
      t(`goal.${template.goal}`),
    ].join(' · ')
  }
}

export function templateText(template: PlanTemplate, locale: Locale) {
  return locale === 'zh'
    ? { name: template.nameZh, suits: template.suitsZh, why: template.whyZh }
    : { name: template.nameEn, suits: template.suitsEn, why: template.whyEn }
}

// A template's detail: its facts, who it suits and why, the weekly sets per
// muscle it plans, and each day's exercises. "Use this plan" copies it into a
// new active plan and opens that plan in the editor.
export function TemplateDetail({ template }: { template: PlanTemplate }) {
  const t = useTranslations('templates')
  const tMuscle = useTranslations('muscle')
  const locale = useLocale()
  const router = useRouter()
  const facts = useTemplateFacts()
  const [saving, setSaving] = useState(false)
  const { suits, why } = templateText(template, locale)
  const weekly = planTemplateWeeklySets(template)
  const muscles = TRAINED_MUSCLES.filter((muscle) => Math.round(weekly[muscle]) > 0).toSorted(
    (a, b) => weekly[b] - weekly[a],
  )

  return (
    <div className="flex flex-col gap-20">
      <p className="text-label text-ink-2">{facts(template)}</p>
      <section className="flex flex-col gap-4">
        <h3 className="text-label text-ink-3">{t('suits')}</h3>
        <p className="text-body text-ink">{suits}</p>
      </section>
      <section className="flex flex-col gap-4">
        <h3 className="text-label text-ink-3">{t('why')}</h3>
        <ul className="flex list-disc flex-col gap-4 pl-20 text-body text-ink">
          {why.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-8">
        <h3 className="text-label text-ink-3">{t('weeklySets')}</h3>
        <dl className="grid grid-cols-3 gap-8">
          {muscles.map((muscle) => (
            <div key={muscle} className="flex flex-col rounded-ctl bg-sunk px-12 py-8">
              <dt className="text-label text-ink-3">{tMuscle(muscle)}</dt>
              <dd className="num text-body text-ink">{Math.round(weekly[muscle])}</dd>
            </div>
          ))}
        </dl>
        <p className="text-label text-ink-3">{t('weeklySetsHint')}</p>
      </section>
      <section className="flex flex-col gap-12">
        <h3 className="text-label text-ink-3">{t('days', { count: template.days.length })}</h3>
        {template.days.map((day) => (
          <div key={day.nameEn} className="flex flex-col rounded-group bg-surface px-16 py-8">
            <h4 className="py-4 text-body font-semibold text-ink">
              {locale === 'zh' ? day.nameZh : day.nameEn}
            </h4>
            <ul>
              {day.items.map((item) => {
                const exercise = findLibraryEntry(item.exerciseId, [])
                return (
                  <li
                    key={item.exerciseId}
                    className="flex items-baseline justify-between gap-12 border-t border-line py-8"
                  >
                    <span className="min-w-0 text-body text-ink">
                      {exercise ? exerciseName(exercise, locale) : ''}
                    </span>
                    <span className="num shrink-0 text-label text-ink-2">
                      {t('itemLine', { sets: item.targetSets, reps: formatRepRange(item) })}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </section>
      <div className="sheet-footer flex flex-col gap-8">
        <Pressable
          disabled={saving}
          onClick={() => {
            setSaving(true)
            void planStore.createFromTemplate(template, locale).then((plan) => {
              router.push(`/workout/plan#${plan.id}`)
            })
          }}
          className="rounded-ctl bg-accent py-12 text-body font-semibold text-accent-ink"
        >
          {t('use')}
        </Pressable>
        <p className="text-center text-label text-ink-3">{t('useHint')}</p>
      </div>
    </div>
  )
}
