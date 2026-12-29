'use client'

import { type AdminAccount, type AdminChange, adminConfig, toLocalDate } from '@gainframe/shared'
import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'

import { formatShortDay } from '@/features/history/dates'
import { Button } from '@/ui/button'
import { SegmentedControl } from '@/ui/segmented-control'
import { Sheet } from '@/ui/sheet'
import { Switch } from '@/ui/switch'

import { useLastUsed } from './account-list'
import { formatCost, formatMb, percentOf, spaceOf } from './figures'
import { SpaceBar } from './space-bar'

const LIMITS = adminConfig.limitChoicesMb.map(String)

interface Controls {
  account: AdminAccount
  /** The server did not confirm the last change; `account` is what it holds now. */
  failed: boolean
  onChange: (change: AdminChange) => void
}

function AiSetting({ account, failed, onChange }: Controls) {
  const t = useTranslations('admin.account')
  const locale = useLocale()
  const [changed, setChanged] = useState(false)
  const { aiAllowed, aiRequestedAt, ai } = account
  const cost = formatCost(ai.costMicroUsd, locale)
  const use = ai.calls === 0 ? t('aiUnused') : t('aiUse', { calls: ai.calls, cost })
  const hint =
    changed && !failed ? t(aiAllowed ? 'aiOnSoon' : 'aiOffSoon') : aiAllowed ? use : t('aiOff')
  if (aiRequestedAt !== null) {
    const day = formatShortDay(toLocalDate(aiRequestedAt, adminConfig.timeZone), locale)
    return (
      <div className="flex flex-col gap-12">
        <p className="text-body">{t('aiRequested', { day })}</p>
        <div className="flex gap-8">
          <Button
            kind="second"
            className="min-w-0 flex-1"
            onClick={() => {
              onChange({ aiRequest: 'declined' })
            }}
          >
            {t('decline')}
          </Button>
          <Button
            kind="main"
            className="min-w-0 flex-1"
            onClick={() => {
              setChanged(true)
              onChange({ aiAllowed: true })
            }}
          >
            {t('approve')}
          </Button>
        </div>
      </div>
    )
  }
  return (
    <Switch
      checked={aiAllowed}
      label={t('ai')}
      hint={hint}
      onChange={(next) => {
        setChanged(true)
        onChange({ aiAllowed: next })
      }}
    />
  )
}

function SpaceLimit({ account, onChange }: Omit<Controls, 'failed'>) {
  const t = useTranslations('admin.account')
  const locale = useLocale()
  const { storedBytes, limitMb } = account
  const short = spaceOf(account) !== 'fine'
  return (
    <div className="flex flex-col gap-12 border-t border-line pt-20">
      <p className="flex items-baseline justify-between gap-12">
        <span className="text-body">{t('space')}</span>
        <span className={`num text-label ${short ? 'text-short' : 'text-ink-2'}`}>
          {formatMb(storedBytes, locale)} / {limitMb} MB
        </span>
      </p>
      <SpaceBar percent={percentOf(storedBytes, limitMb * 1_000_000)} short={short} />
      <SegmentedControl
        label={t('limit')}
        options={LIMITS}
        value={LIMITS.includes(String(limitMb)) ? String(limitMb) : null}
        optionLabel={(option) => `${option} MB`}
        onChange={(option) => {
          const limit = adminConfig.limitChoicesMb.find((choice) => String(choice) === option)
          if (limit !== undefined && limit !== limitMb) onChange({ limitMb: limit })
        }}
      />
    </div>
  )
}

function PauseBackup({ account: { backupPaused }, onChange }: Omit<Controls, 'failed'>) {
  const t = useTranslations('admin.account')
  const [asking, setAsking] = useState(false)
  return (
    <div className="flex flex-col gap-12 border-t border-line pt-20">
      <p className="text-label text-ink-2">{t(backupPaused ? 'pausedLine' : 'pauseLine')}</p>
      <Button
        kind={backupPaused ? 'second' : 'delete'}
        onClick={() => {
          if (!backupPaused && !asking) {
            setAsking(true)
            return
          }
          setAsking(false)
          onChange({ backupPaused: !backupPaused })
        }}
      >
        {t(backupPaused ? 'resume' : asking ? 'pauseConfirm' : 'pause')}
      </Button>
    </div>
  )
}

/** One account's three settings. A change shows at once; without the server's word the settings are read again. */
export function AccountSheet({
  open,
  asOf,
  onClose,
  account,
  failed,
  onChange,
}: Controls & { open: boolean; asOf: string; onClose: () => void }) {
  const t = useTranslations('admin.account')
  const tAccounts = useTranslations('admin.accounts')
  const locale = useLocale()
  const lastUsed = useLastUsed(asOf)
  const joined = formatShortDay(toLocalDate(account.joinedAt, adminConfig.timeZone), locale)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={account.email ?? tAccounts('noEmail')}
      closeLabel={t('close')}
    >
      <div className="flex flex-col gap-20">
        <p className="text-label text-ink-2">
          {t('joined', { day: joined, used: lastUsed(account) })}
        </p>
        <AiSetting account={account} failed={failed} onChange={onChange} />
        <SpaceLimit account={account} onChange={onChange} />
        <PauseBackup account={account} onChange={onChange} />
        {failed && (
          <p role="alert" className="text-label text-short">
            {t('failed')}
          </p>
        )}
      </div>
    </Sheet>
  )
}
