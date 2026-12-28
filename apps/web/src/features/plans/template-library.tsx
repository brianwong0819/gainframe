'use client'

import {
  PLAN_TEMPLATES,
  type PlanTemplate,
  type PlanTemplateSplit,
  planTemplateEquipment,
} from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { Facts } from '@/ui/facts'
import { Chevron } from '@/ui/chevron'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

import { TemplateDetail, templateText, useTemplateFacts } from './template-detail'

const SPLITS: readonly PlanTemplateSplit[] = ['full_body', 'upper_lower', 'push_pull_legs']

// The ready-made plans grouped by split. A card opens the template's detail in
// a sheet, where it can be copied into the user's plans.
export function TemplateLibrary() {
  const t = useTranslations('templates')
  const tEquipment = useTranslations('equipment')
  const locale = useLocale()
  const facts = useTemplateFacts()
  const [picked, setPicked] = useState<PlanTemplate | null>(null)
  const [open, setOpen] = useState(false)

  return (
    <>
      {SPLITS.map((split) => (
        <section key={split} className="flex flex-col gap-8" aria-labelledby={`split-${split}`}>
          <header className="flex flex-col">
            <h2 id={`split-${split}`} className="text-section">
              {t(`split.${split}`)}
            </h2>
            <p className="text-label text-ink-3">{t(`splitHint.${split}`)}</p>
          </header>
          {PLAN_TEMPLATES.filter((template) => template.split === split).map((template) => {
            const { name, suits } = templateText(template, locale)
            const equipment = planTemplateEquipment(template)
            return (
              <Pressable
                key={template.id}
                onClick={() => {
                  setPicked(template)
                  setOpen(true)
                }}
                className="flex items-center justify-between gap-12 rounded-group bg-surface p-16 text-left"
              >
                <span className="flex min-w-0 flex-col gap-4">
                  <span className="text-body font-semibold text-ink">{name}</span>
                  <span className="text-label text-ink-2">
                    <Facts facts={facts(template)} />
                  </span>
                  <span className="text-label text-ink-3">{suits}</span>
                  <span className="text-label text-ink-3">
                    {equipment.length === 0
                      ? t('bodyweightOnly')
                      : t('equipment', {
                          list: equipment.map((item) => tEquipment(item)).join(t('listSeparator')),
                        })}
                  </span>
                </span>
                <span className="shrink-0 text-ink-3">
                  <Chevron direction="right" />
                </span>
              </Pressable>
            )
          })}
        </section>
      ))}
      <p className="text-label text-ink-3">{t('sources')}</p>
      <Sheet
        open={open}
        onClose={() => {
          setOpen(false)
        }}
        title={picked ? templateText(picked, locale).name : ''}
        closeLabel={t('close')}
      >
        {picked && <TemplateDetail template={picked} />}
      </Sheet>
    </>
  )
}
