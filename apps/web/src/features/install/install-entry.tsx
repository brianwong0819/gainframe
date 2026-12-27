'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'

import { Button } from '@/ui/button'
import { CardRowContent, cardRowClass } from '@/ui/card-row'
import { Pressable } from '@/ui/pressable'
import { Sheet } from '@/ui/sheet'

import { InstallGuide } from './install-guide'

// The ways to the guide (M7-40). `browser-only` hides each in the installed
// app, which has nothing left to add; in CSS, so nothing moves on hydration.

function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('install')
  return (
    <Sheet open={open} onClose={onClose} title={t('title')} closeLabel={t('close')}>
      <InstallGuide />
    </Sheet>
  )
}

/** A row of a card; `quiet` where the card's other rows have no bold title (Settings). */
export function InstallRow({ quiet = false }: { quiet?: boolean }) {
  const t = useTranslations('install')
  const [open, setOpen] = useState(false)
  return (
    <div className="browser-only">
      <Pressable
        onClick={() => {
          setOpen(true)
        }}
        className={cardRowClass}
      >
        <CardRowContent
          title={quiet ? <span className="font-normal">{t('title')}</span> : t('title')}
        >
          <span className={`text-label ${quiet ? 'text-ink-3' : 'text-ink-2'}`}>
            {t('rowHint')}
          </span>
        </CardRowContent>
      </Pressable>
      <InstallSheet
        open={open}
        onClose={() => {
          setOpen(false)
        }}
      />
    </div>
  )
}

/** The intro page's second button. */
export function InstallButton() {
  const t = useTranslations('install')
  const [open, setOpen] = useState(false)
  return (
    <div className="browser-only">
      <Button
        kind="quiet"
        className="w-full"
        onClick={() => {
          setOpen(true)
        }}
      >
        {t('title')}
      </Button>
      <InstallSheet
        open={open}
        onClose={() => {
          setOpen(false)
        }}
      />
    </div>
  )
}
